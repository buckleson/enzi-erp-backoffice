import { describe, expect, it } from "vitest";
import type { FxRate, Supplier } from "../masters";
import type { PriceListEntry } from "./price-list";
import { PurchaseOrderSchema, type PurchaseOrder } from "./purchase-order";
import { draftPos, pickProblem, type DraftOrder, type PickedBuy } from "./suggested-po";

const sup = (id: string, over: Partial<Supplier> = {}) =>
  ({ id, name: `Name ${id}`, currency: "INR", paymentTerms: "Net 30", status: "active", ...over }) as Supplier;
const suppliers = [
  sup("s1"),
  sup("s2", { paymentTerms: "Net 45" }),
  sup("s3", { status: "on-hold" }),
  sup("s4", { currency: "EUR", name: "Lyon Mills" }),
  sup("s5"),
  sup("s6", { currency: "SGD", paymentTerms: "Advance" }),
];
const pick = (over: Partial<PickedBuy> = {}): PickedBuy => ({
  materialId: "m1",
  materialCode: "FAB-1",
  locationId: "loc-a",
  uom: "kg",
  suggestedQty: 760,
  defaultSupplierId: "s1",
  why: "Below min",
  qty: 760,
  supplierId: "s1",
  ...over,
});
const ctx = (over = {}) => ({
  suppliers,
  priceLists: [] as PriceListEntry[],
  pos: [] as PurchaseOrder[],
  fx: [] as FxRate[],
  user: { id: "u1", name: "Asha" },
  at: "2026-12-18T10:00:00.000Z",
  today: "2026-12-18",
  companyOf: () => "co-in",
  ...over,
});
const built = (picked: PickedBuy[], c = ctx()): DraftOrder[] => {
  const r = draftPos(picked, c);
  if (!r.ok) throw new Error(r.error);
  return r.orders;
};
const price = (over: Partial<PriceListEntry>) =>
  ({ id: "p", createdAt: "", updatedAt: "", supplierId: "s1", materialId: "m1", rate: 45, currency: "INR", validFrom: "2026-01-01", ...over }) as PriceListEntry;
const po = (over: Partial<PurchaseOrder>) =>
  ({ supplierId: "s1", status: "sent", orderDate: "2026-11-01", lines: [{ materialId: "m1", rate: 30 }], ...over }) as PurchaseOrder;

describe("draftPos validation order (AC 3, R9)", () => {
  it("builds nothing when line 3 is bad and lines 1-2 are good, naming line 3", () => {
    const r = draftPos([pick(), pick({ materialId: "m2", materialCode: "FAB-2" }), pick({ materialId: "m3", materialCode: "FAB-3", supplierId: undefined })], ctx());
    expect(r).toEqual({ ok: false, error: "Choose a supplier for FAB-3." });
  });

  it("runs the FX check after every line check", () => {
    const eur = pick({ supplierId: "s4", defaultSupplierId: "s4" });
    const bad = pick({ materialId: "m3", materialCode: "FAB-3", qty: 0, suggestedQty: 0 });
    expect(draftPos([eur, pick({ materialId: "m2" }), bad], ctx())).toEqual({ ok: false, error: "Enter a quantity above zero for FAB-3." });
  });

  it("refuses an unknown supplier id with the choose sentence", () =>
    expect(pickProblem(pick({ supplierId: "nope", defaultSupplierId: "nope" }), suppliers)).toBe("Choose a supplier for FAB-1."));
});

describe("override reasons (R9, D6)", () => {
  it("treats a reason of spaces, tabs and newlines as missing", () =>
    expect(pickProblem(pick({ qty: 800, overrideReason: " \t\n " }), suppliers)).toBe("Say why you changed FAB-1."));

  it("needs no reason for the same qty, including 800.0 vs 800", () => {
    expect(pickProblem(pick({ suggestedQty: 800, qty: 800.0 }), suppliers)).toBeNull();
    expect(pickProblem(pick({ suggestedQty: 800.0, qty: 800 }), suppliers)).toBeNull();
  });

  it("needs no reason when the supplier is changed back to the default", () => {
    expect(pickProblem(pick({ supplierId: "s1", defaultSupplierId: "s1" }), suppliers)).toBeNull();
    const [o] = built([pick({ supplierId: "s1", defaultSupplierId: "s1" })], ctx({ priceLists: [price({})] }));
    expect(o.notes).toBe("FAB-1: Below min");
  });

  it("does not count picking a supplier where none was suggested as a change (R5)", () => {
    const p = pick({ defaultSupplierId: undefined, supplierId: "s2" });
    expect(pickProblem(p, suppliers)).toBeNull();
    const [o] = built([p], ctx({ priceLists: [price({ supplierId: "s2" })] }));
    expect(o.notes).toBe("FAB-1: Below min");
  });

  it("still notes a qty change, without a supplier part, when none was suggested", () => {
    const [o] = built([pick({ defaultSupplierId: undefined, supplierId: "s2", qty: 800, overrideReason: "Bulk" })], ctx({ priceLists: [price({ supplierId: "s2" })] }));
    expect(o.notes).toBe("FAB-1: Below min Changed from 760 to 800 kg: Bulk.");
  });

  it("trims the reason in the notes", () => {
    const [o] = built([pick({ qty: 800, overrideReason: "  Bulk deal  " })], ctx({ priceLists: [price({})] }));
    expect(o.notes).toBe("FAB-1: Below min Changed from 760 to 800 kg: Bulk deal.");
  });
});

describe("quantities (R9)", () => {
  it("accepts pcs 1 and kg 0.25", () => {
    expect(pickProblem(pick({ uom: "pcs", qty: 1, suggestedQty: 1 }), suppliers)).toBeNull();
    expect(pickProblem(pick({ uom: "kg", qty: 0.25, suggestedQty: 0.25 }), suppliers)).toBeNull();
  });

  it.each([-1, -0.25, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])("refuses kg qty %s", (qty) =>
    expect(pickProblem(pick({ qty, suggestedQty: qty, overrideReason: "x" }), suppliers)).toBe("Enter a quantity above zero for FAB-1."),
  );

  it.each([-1, 0, 2.5, Number.NaN, Number.POSITIVE_INFINITY])("refuses pcs qty %s", (qty) =>
    expect(pickProblem(pick({ uom: "pcs", qty, suggestedQty: qty, overrideReason: "x" }), suppliers)).toBe(
      "Enter a whole number of pieces above zero for FAB-1.",
    ),
  );

  it("checks hold before quantity", () =>
    expect(pickProblem(pick({ supplierId: "s3", defaultSupplierId: "s3", qty: 0 }), suppliers)).toBe("Name s3 is on hold: pick another supplier for FAB-1."));
});

describe("grouping (AC 4)", () => {
  it("orders 3 suppliers x 2 places by first tick, lines in ticked order", () => {
    const t = (materialId: string, supplierId: string, locationId: string) => pick({ materialId, materialCode: materialId, supplierId, defaultSupplierId: supplierId, locationId });
    const orders = built([t("m1", "s2", "loc-b"), t("m2", "s1", "loc-a"), t("m3", "s2", "loc-b"), t("m4", "s5", "loc-a"), t("m5", "s1", "loc-a"), t("m6", "s2", "loc-a"), t("m7", "s5", "loc-b")]);
    expect(orders.map((o) => [o.supplierId, o.deliverToId, o.lines.map((l) => l.materialId)])).toEqual([
      ["s2", "loc-b", ["m1", "m3"]],
      ["s1", "loc-a", ["m2", "m5"]],
      ["s5", "loc-a", ["m4"]],
      ["s2", "loc-a", ["m6"]],
      ["s5", "loc-b", ["m7"]],
    ]);
  });

  it("keeps duplicate ticks of one material for one supplier as two lines", () => {
    const orders = built([pick(), pick({ qty: 100, suggestedQty: 100 })]);
    expect(orders).toHaveLength(1);
    expect(orders[0].lines.map((l) => l.qty)).toEqual([760, 100]);
    expect(orders[0].history[0].text).toBe("Created from Suggested buys (2 lines).");
  });
});

describe("FX and currency (AC 4)", () => {
  it("takes the latest SGD rate by date, ignoring other currencies", () => {
    const fx = [
      { id: "a", date: "2026-12-01", from: "SGD", to: "INR", rate: 62 },
      { id: "b", date: "2026-12-15", from: "SGD", to: "INR", rate: 64 },
      { id: "c", date: "2026-12-17", from: "EUR", to: "INR", rate: 95 },
      { id: "d", date: "2026-12-10", from: "SGD", to: "INR", rate: 63 },
    ] as FxRate[];
    const [o] = built([pick({ supplierId: "s6", defaultSupplierId: "s6" })], ctx({ fx }));
    expect(o).toMatchObject({ currency: "SGD", fxRate: 64, paymentTerms: "Advance" });
  });

  it("refuses a EUR supplier without a rate with the exact sentence, even when other rates exist", () => {
    const fx = [{ id: "a", date: "2026-12-01", from: "SGD", to: "INR", rate: 62 }] as FxRate[];
    expect(draftPos([pick(), pick({ supplierId: "s4", defaultSupplierId: "s4" })], ctx({ fx }))).toEqual({
      ok: false,
      error: "There is no exchange rate for EUR yet; add one before buying from Lyon Mills.",
    });
  });

  it("gives an INR supplier fxRate 1 even when INR rows exist", () => {
    const fx = [{ id: "a", date: "2026-12-01", from: "INR", to: "INR", rate: 7 }] as FxRate[];
    const [o] = built([pick({ supplierId: "s2", defaultSupplierId: "s2" })], ctx({ fx }));
    expect(o).toMatchObject({ currency: "INR", fxRate: 1, paymentTerms: "Net 45" });
  });
});

describe("rate fallbacks (R5)", () => {
  it("uses the price list over the last PO, honouring the qty break", () => {
    const priceLists = [price({ rate: 45 }), price({ id: "q", rate: 40, minQty: 1000 })];
    const pos = [po({})];
    expect(built([pick({ qty: 999, suggestedQty: 999 })], ctx({ priceLists, pos }))[0].lines[0].rate).toBe(45);
    expect(built([pick({ qty: 1000, suggestedQty: 1000 })], ctx({ priceLists, pos }))[0].lines[0].rate).toBe(40);
  });

  it("ignores expired, future and other-supplier price entries", () => {
    const priceLists = [
      price({ rate: 11, validTo: "2026-12-17" }),
      price({ id: "f", rate: 12, validFrom: "2026-12-19" }),
      price({ id: "o", rate: 13, supplierId: "s2" }),
    ];
    expect(built([pick()], ctx({ priceLists, pos: [po({})] }))[0].lines[0].rate).toBe(30);
    expect(built([pick()], ctx({ priceLists: [price({ rate: 14, validTo: "2026-12-18" })] }))[0].lines[0].rate).toBe(14);
  });

  it("takes the latest non-cancelled PO from that supplier", () => {
    const pos = [
      po({ orderDate: "2026-10-01", lines: [{ materialId: "m1", rate: 20 }] as PurchaseOrder["lines"] }),
      po({ orderDate: "2026-11-15", lines: [{ materialId: "m1", rate: 25 }] as PurchaseOrder["lines"] }),
      po({ orderDate: "2026-12-10", status: "cancelled", lines: [{ materialId: "m1", rate: 99 }] as PurchaseOrder["lines"] }),
      po({ orderDate: "2026-12-12", supplierId: "s2", lines: [{ materialId: "m1", rate: 88 }] as PurchaseOrder["lines"] }),
      po({ orderDate: "2026-12-14", lines: [{ materialId: "m9", rate: 77 }] as PurchaseOrder["lines"] }),
    ];
    const [o] = built([pick()], ctx({ pos }));
    expect(o.lines[0].rate).toBe(25);
    expect(o.notes).not.toContain("No agreed price");
  });

  it("falls back to 0 with the note when only a cancelled PO exists", () => {
    const [o] = built([pick()], ctx({ pos: [po({ status: "cancelled" })] }));
    expect(o.lines[0].rate).toBe(0);
    expect(o.notes).toBe("FAB-1: Below min No agreed price; set it on the PO.");
  });

  it("puts the override before the no-price note", () => {
    const [o] = built([pick({ qty: 800, overrideReason: "Bulk" })]);
    expect(o.notes).toBe("FAB-1: Below min Changed from 760 to 800 kg: Bulk. No agreed price; set it on the PO.");
  });
});

describe("fields (AC 5, D2, D3)", () => {
  it("sets dueDate across a year end and a month end", () => {
    expect(built([pick()], ctx({ today: "2026-12-20" }))[0].lines[0].dueDate).toBe("2027-01-10");
    expect(built([pick()], ctx({ today: "2027-02-20", leadDays: 9 }))[0].lines[0].dueDate).toBe("2027-03-01");
    expect(built([pick()], ctx({ today: "2028-02-28", leadDays: 1 }))[0].lines[0].dueDate).toBe("2028-02-29");
    expect(built([pick()], ctx({ leadDays: 0 }))[0].lines[0].dueDate).toBe("2026-12-18");
  });

  it("sets tax, tolerance, received, invoiced and unique line ids", () => {
    const orders = built([pick(), pick({ materialId: "m2" }), pick({ materialId: "m3", locationId: "loc-b" })]);
    const lines = orders.flatMap((o) => o.lines);
    for (const l of lines) expect(l).toMatchObject({ taxPct: 5, tolerancePct: 5, receivedQty: 0, invoicedQty: 0 });
    expect(new Set(lines.map((l) => l.id)).size).toBe(3);
    expect(orders[0].charges).toEqual({ freight: 0, insurance: 0, duty: 0, other: 0 });
  });

  it("takes the company from companyOf per place", () => {
    const companyOf = (loc: string) => (loc === "loc-sg" ? "co-sg" : "co-in");
    const orders = built([pick(), pick({ locationId: "loc-sg" })], ctx({ companyOf }));
    expect(orders.map((o) => [o.deliverToId, o.companyId])).toEqual([
      ["loc-a", "co-in"],
      ["loc-sg", "co-sg"],
    ]);
  });
});

describe("notes, history and purpose (AC 5)", () => {
  it("writes one line exactly", () => {
    const [o] = built([pick({ qty: 800, overrideReason: "Bulk deal" })], ctx({ priceLists: [price({})] }));
    expect(o).toMatchObject({ purpose: "Suggested buys, 2026-12-18", orderDate: "2026-12-18", ownerId: "u1", status: "draft" });
    expect(o.notes).toBe("FAB-1: Below min Changed from 760 to 800 kg: Bulk deal.");
    expect(o.history).toEqual([{ at: "2026-12-18T10:00:00.000Z", by: "Asha", text: "Created from Suggested buys (1 line)." }]);
  });

  it("writes two lines exactly, qty and supplier joined by and", () => {
    const priceLists = [price({ supplierId: "s2" }), price({ supplierId: "s2", materialId: "m2" })];
    const [o] = built(
      [
        pick({ supplierId: "s2", qty: 800, overrideReason: "Cheaper" }),
        pick({ materialId: "m2", materialCode: "TRM-2", uom: "pcs", suggestedQty: 40, qty: 40, supplierId: "s2", defaultSupplierId: "s2", why: "Order waits" }),
      ],
      ctx({ priceLists }),
    );
    expect(o.notes).toBe("FAB-1: Below min Changed from 760 to 800 kg and supplier changed from Name s1 to Name s2: Cheaper.\nTRM-2: Order waits");
    expect(o.history).toEqual([{ at: "2026-12-18T10:00:00.000Z", by: "Asha", text: "Created from Suggested buys (2 lines)." }]);
  });

  it("writes a supplier-only change with a capital S", () => {
    const [o] = built([pick({ supplierId: "s2", overrideReason: "Faster" })], ctx({ priceLists: [price({ supplierId: "s2" })] }));
    expect(o.notes).toBe("FAB-1: Below min Supplier changed from Name s1 to Name s2: Faster.");
  });

  it("writes en-IN numbers in a changed qty", () => {
    const [o] = built([pick({ suggestedQty: 1500, qty: 2000, overrideReason: "Bulk" })], ctx({ priceLists: [price({})] }));
    expect(o.notes).toBe("FAB-1: Below min Changed from 1,500 to 2,000 kg: Bulk.");
  });
});

describe("schema and purity (AC 6)", () => {
  it("passes PurchaseOrderSchema for every order, including rate 0 and a foreign one", () => {
    const fx = [{ id: "a", date: "2026-12-01", from: "SGD", to: "INR", rate: 62 }] as FxRate[];
    const orders = built(
      [pick(), pick({ supplierId: "s6", defaultSupplierId: "s6" }), pick({ uom: "pcs", qty: 1, suggestedQty: 1, locationId: "loc-b" }), pick({ uom: "kg", qty: 0.25, suggestedQty: 0.25, materialId: "m2" })],
      ctx({ fx }),
    );
    expect(orders).toHaveLength(3);
    for (const o of orders) {
      const parsed = PurchaseOrderSchema.safeParse({ ...o, id: "po1", number: "PO-1", createdAt: "x", updatedAt: "x" });
      expect(parsed.success, JSON.stringify(parsed.error?.issues)).toBe(true);
    }
  });

  it("does not mutate its input", () => {
    const picked = [pick({ qty: 800, overrideReason: "  Bulk  " }), pick({ materialId: "m2", supplierId: "s2", defaultSupplierId: "s2" })];
    const c = ctx({ priceLists: [price({})], pos: [po({ supplierId: "s2", lines: [{ materialId: "m2", rate: 9 }] as PurchaseOrder["lines"] }), po({ orderDate: "2026-01-01" })] });
    const before = structuredClone({ picked, priceLists: c.priceLists, pos: c.pos, fx: c.fx, suppliers: c.suppliers });
    built(picked, c);
    expect({ picked, priceLists: c.priceLists, pos: c.pos, fx: c.fx, suppliers: c.suppliers }).toEqual(before);
    expect(c.pos.map((p) => p.orderDate)).toEqual(["2026-11-01", "2026-01-01"]);
  });
});
