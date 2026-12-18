import { describe, expect, it } from "vitest";

import type { Actor } from "../procurement/requisition";
import type { Order } from "../sales/order";
import { ProductionOrderSchema, createProductionOrder, defaultPlan, type NewProductionOrderInput, type ProductionOrder } from "./order";
import type { StageDef } from "./stages";

const user: Actor = { id: "u1", name: "sourcing", role: "sourcing" };
const ctx = { user, at: "2026-12-10T10:00:00.000Z" };
const EXF = "2027-01-31";

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    for (const v of Object.values(o as object)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

const ALT: StageDef[] = ["cut", "embroidery", "stitch", "finish", "pack"].map((name) => ({ name, mode: "in-house" as const }));

const base = (over: Partial<NewProductionOrderInput> = {}): NewProductionOrderInput => ({
  po: {
    id: "po1",
    number: "PO-IN-000224",
    kind: "job-work",
    status: "confirmed",
    components: [{ materialId: "fab", qtyPerUnit: 1.2, uom: "m" }],
    lines: [{ id: "l1", materialId: "gar", qty: 100, uom: "pcs", rate: 10, taxPct: 5, tolerancePct: 0, dueDate: EXF, receivedQty: 0, invoicedQty: 0 }],
  },
  poLineId: "l1",
  material: { kind: "garment", styleCode: "pace-tee", colourCode: "ember" },
  style: { id: "st1", code: "pace-tee", sizes: ["S", "M"] },
  techPack: { id: "tp1", version: 2, status: "approved" },
  bulkSampleApproved: true,
  fabricBy: "enzi",
  sizeRatio: [
    { size: "S", qty: 40 },
    { size: "M", qty: 60 },
  ],
  plan: defaultPlan(EXF),
  existing: [],
  ...over,
});

type Line = Order["lines"][number];
const line = (skuId: string, over: Partial<Line> = {}): Line => ({
  skuId,
  qty: 10,
  unitPrice: 999,
  reservedQty: 0,
  shippedQty: 0,
  cancelledQty: 0,
  returnedQty: 0,
  ...over,
});
const web = (...lines: Line[]): Pick<Order, "id" | "number" | "lines"> => ({ id: "so1", number: "ENZ-100245", lines });
const EMBER = "sku-pace-tee-ember-m";
const NO_ORDER = "Choose the customer order this is made for.";
const NOT_OPEN = "ENZ-100245 has no open pieces of this style and colour.";

const run = (over: Partial<NewProductionOrderInput> = {}) => createProductionOrder(base(over), ctx);
const toOrder = (...lines: Line[]) => run({ supply: "to-order", salesOrder: web(...lines) });
const refused = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);
const stored = (r: ReturnType<typeof run>): ProductionOrder => {
  if (!r.ok) throw new Error(r.error);
  return { id: "prd1", createdAt: "t", updatedAt: "t", ...r.patch };
};

describe("E16.4 edge: to-order refusals (R11, AC 2-3)", () => {
  it("to-order with no order refuses with the exact sentence", () => {
    expect(run({ supply: "to-order" })).toEqual({ ok: false, error: NO_ORDER });
    expect(run({ supply: "to-order", salesOrder: undefined })).toEqual({ ok: false, error: NO_ORDER });
  });

  it("a fully cancelled matching line is not open", () => {
    expect(toOrder(line(EMBER, { cancelledQty: 10 }))).toEqual({ ok: false, error: NOT_OPEN });
  });

  it("a fully shipped matching line is not open", () => {
    expect(toOrder(line(EMBER, { shippedQty: 10 }))).toEqual({ ok: false, error: NOT_OPEN });
  });

  it("cancelled + shipped down to exactly 0 open is refused", () => {
    expect(toOrder(line(EMBER, { cancelledQty: 3, shippedQty: 7 }))).toEqual({ ok: false, error: NOT_OPEN });
  });

  it("over-cancelled/over-shipped (negative open) is refused", () => {
    expect(refused(toOrder(line(EMBER, { cancelledQty: 6, shippedQty: 6 })))).toBe(NOT_OPEN);
  });

  it("exactly 1 open piece left is accepted (boundary)", () => {
    expect(toOrder(line(EMBER, { cancelledQty: 4, shippedQty: 5 })).ok).toBe(true);
    expect(toOrder(line(EMBER, { qty: 1 })).ok).toBe(true);
  });

  it("returnedQty and reservedQty are ignored when deciding open", () => {
    // fully shipped then all returned: still not open
    expect(refused(toOrder(line(EMBER, { shippedQty: 10, returnedQty: 10 })))).toBe(NOT_OPEN);
    // fully reserved but not shipped: still open
    expect(toOrder(line(EMBER, { reservedQty: 10 })).ok).toBe(true);
  });

  it("size is ignored: a line in a size the style does not make still matches", () => {
    expect(toOrder(line("sku-pace-tee-ember-xl")).ok).toBe(true);
  });

  it("a line of another colour only is refused", () => {
    expect(toOrder(line("sku-pace-tee-sage-m"))).toEqual({ ok: false, error: NOT_OPEN });
  });

  it("a line whose style code is a prefix of this style's code is refused", () => {
    // parses as styleCode "pace", colour "ember"
    expect(toOrder(line("sku-pace-ember-m"))).toEqual({ ok: false, error: NOT_OPEN });
  });

  it("a line whose style code extends this style's code is refused", () => {
    // parses as styleCode "pace-tee-long", colour "ember"
    expect(toOrder(line("sku-pace-tee-long-ember-m"))).toEqual({ ok: false, error: NOT_OPEN });
  });

  it("a colour that only shares a prefix does not match", () => {
    expect(refused(toOrder(line("sku-pace-tee-emberx-m")))).toBe(NOT_OPEN);
  });

  it("a malformed skuId never matches and does not throw", () => {
    for (const bad of ["", "pace-tee-ember-m", "sku-pace-tee-ember", "sku-pace-tee-ember-zz", "SKU-PACE-TEE-EMBER-M", "sku--ember-m"]) {
      expect(refused(toOrder(line(bad))), bad).toBe(NOT_OPEN);
    }
  });

  it("two matching lines, one closed and one open, is accepted (either order)", () => {
    expect(toOrder(line(EMBER, { shippedQty: 10 }), line("sku-pace-tee-ember-s")).ok).toBe(true);
    expect(toOrder(line("sku-pace-tee-ember-s"), line(EMBER, { cancelledQty: 10 })).ok).toBe(true);
  });

  it("two matching lines, both closed, is refused", () => {
    expect(refused(toOrder(line(EMBER, { shippedQty: 10 }), line("sku-pace-tee-ember-s", { cancelledQty: 10 })))).toBe(NOT_OPEN);
  });

  it("an open line of another colour does not rescue a closed matching line", () => {
    expect(refused(toOrder(line(EMBER, { shippedQty: 10 }), line("sku-pace-tee-sage-m")))).toBe(NOT_OPEN);
  });

  it("an order with no lines is refused", () => {
    expect(toOrder()).toEqual({ ok: false, error: NOT_OPEN });
  });

  it("the refusal names the order's own number", () => {
    const r = run({ supply: "to-order", salesOrder: { id: "so9", number: "ENZ-999999", lines: [] } });
    expect(refused(r)).toBe("ENZ-999999 has no open pieces of this style and colour.");
  });
});

describe("E16.4 edge: history text (R11)", () => {
  it("to-order appends ', made to order for <ENZ-...>' exactly", () => {
    const o = stored(toOrder(line(EMBER)));
    expect(o.history).toHaveLength(1);
    expect(o.history[0].text).toBe("sourcing planned production PRD-000001 for PO-IN-000224, made to order for ENZ-100245.");
  });

  it("to-stock text is unchanged, with or without an order given", () => {
    const want = "sourcing planned production PRD-000001 for PO-IN-000224.";
    expect(stored(run({ supply: "to-stock" })).history[0].text).toBe(want);
    expect(stored(run({ supply: "to-stock", salesOrder: web(line(EMBER)) })).history[0].text).toBe(want);
    expect(stored(run()).history[0].text).toBe(want);
  });
});

describe("E16.4 edge: stored fields (AC 1-2)", () => {
  it("to-stock with an order ignores it, even a closed one, and stores no salesOrderId", () => {
    const o = stored(run({ supply: "to-stock", salesOrder: web(line(EMBER, { cancelledQty: 10 })) }));
    expect(o.supply).toBe("to-stock");
    expect(o).not.toHaveProperty("salesOrderId");
  });

  it("supply absent defaults to to-stock, even with an order given", () => {
    const o = stored(run({ salesOrder: web(line(EMBER)) }));
    expect(o.supply).toBe("to-stock");
    expect(o).not.toHaveProperty("salesOrderId");
  });

  it("to-order stores supply and the order id", () => {
    const o = stored(toOrder(line(EMBER)));
    expect(o.supply).toBe("to-order");
    expect(o.salesOrderId).toBe("so1");
  });

  it("stored to-order and to-stock records parse with ProductionOrderSchema", () => {
    expect(ProductionOrderSchema.safeParse(stored(toOrder(line(EMBER)))).success).toBe(true);
    expect(ProductionOrderSchema.safeParse(stored(run())).success).toBe(true);
  });

  it("legacy records without supply or salesOrderId still parse", () => {
    const { supply: _s, salesOrderId: _id, ...legacy } = stored(run());
    expect(ProductionOrderSchema.safeParse(legacy).success).toBe(true);
  });

  it("the schema refuses an unknown supply value and an empty salesOrderId", () => {
    const o = stored(run());
    expect(ProductionOrderSchema.safeParse({ ...o, supply: "to-plan" }).success).toBe(false);
    expect(ProductionOrderSchema.safeParse({ ...o, supply: "" }).success).toBe(false);
    expect(ProductionOrderSchema.safeParse({ ...o, supply: null }).success).toBe(false);
    expect(ProductionOrderSchema.safeParse({ ...o, supply: "to-order", salesOrderId: "" }).success).toBe(false);
  });

  it("an unknown supply value at runtime is treated as to-stock (pins current behaviour)", () => {
    const o = stored(run({ supply: "bogus" as never, salesOrder: web(line(EMBER)) }));
    expect(o.supply).toBe("to-stock");
    expect(o).not.toHaveProperty("salesOrderId");
  });
});

describe("E16.4 edge: order of checks", () => {
  it("a missing alternate stage list beats a supply refusal", () => {
    expect(refused(run({ stageList: "alternate", supply: "to-order" }))).toBe("This style has no alternate stage list.");
    expect(refused(run({ stageList: "alternate", supply: "to-order", salesOrder: web() }))).toBe("This style has no alternate stage list.");
  });

  it("a supply refusal beats a plan problem", () => {
    const badPlan = { ...defaultPlan(EXF), cut: "2027-02-30" };
    expect(refused(run({ plan: badPlan }))).toMatch(/date is not a real date\.$/);
    expect(refused(run({ plan: badPlan, supply: "to-order" }))).toBe(NO_ORDER);
    expect(refused(run({ plan: badPlan, supply: "to-order", salesOrder: web() }))).toBe(NOT_OPEN);
  });

  it("a supply refusal beats the fabric-component rule", () => {
    const po = { ...base().po, components: [] };
    expect(refused(run({ po }))).toMatch(/at least one material component/);
    expect(refused(run({ po, supply: "to-order" }))).toBe(NO_ORDER);
  });

  it("the to-order check uses the alternate list's plan when the alternate list is chosen", () => {
    const style = { id: "st1", code: "pace-tee", sizes: ["S", "M"] as ("S" | "M")[], altStages: { name: "With embroidery", stages: ALT } };
    const o = stored(run({ style, stageList: "alternate", plan: defaultPlan(EXF, ALT), supply: "to-order", salesOrder: web(line(EMBER)) }));
    expect(o.supply).toBe("to-order");
    expect(o.salesOrderId).toBe("so1");
  });
});

describe("E16.4 edge: purity", () => {
  it("deep-frozen inputs are not mutated and the result does not share the order lines", () => {
    const so = deepFreeze(web(line(EMBER), line("sku-pace-tee-sage-s")));
    const input = deepFreeze(base({ supply: "to-order", salesOrder: so }));
    const snapshot = JSON.stringify(input);
    const r = createProductionOrder(input, ctx);
    expect(r.ok).toBe(true);
    expect(JSON.stringify(input)).toBe(snapshot);
  });

  it("deep-frozen refusals do not throw", () => {
    const input = deepFreeze(base({ supply: "to-order", salesOrder: web(line(EMBER, { shippedQty: 10 })) }));
    expect(refused(createProductionOrder(input, ctx))).toBe(NOT_OPEN);
  });

  it("same input twice gives the same result", () => {
    const input = deepFreeze(base({ supply: "to-order", salesOrder: web(line(EMBER)) }));
    expect(createProductionOrder(input, ctx)).toEqual(createProductionOrder(input, ctx));
  });
});
