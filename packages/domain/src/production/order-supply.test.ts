import { describe, expect, it } from "vitest";

import type { Actor } from "../procurement/requisition";
import type { Order } from "../sales/order";
import { SUPPLY_LABELS, SUPPLY_MODES, ProductionOrderSchema, createProductionOrder, defaultPlan, type NewProductionOrderInput } from "./order";

const user: Actor = { id: "u1", name: "sourcing", role: "sourcing" };
const ctx = { user, at: "2026-12-10T10:00:00.000Z" };

const base = (over: Partial<NewProductionOrderInput> = {}): NewProductionOrderInput => ({
  po: {
    id: "po1",
    number: "PO-IN-000224",
    kind: "job-work",
    status: "confirmed",
    components: [{ materialId: "fab", qtyPerUnit: 1.2, uom: "m" }],
    lines: [{ id: "l1", materialId: "gar", qty: 100, uom: "pcs", rate: 10, taxPct: 5, tolerancePct: 0, dueDate: "2027-01-31", receivedQty: 0, invoicedQty: 0 }],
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
  plan: defaultPlan("2027-01-31"),
  existing: [],
  ...over,
});

const line = (skuId: string, over: Partial<Order["lines"][number]> = {}): Order["lines"][number] => ({
  skuId,
  qty: 10,
  unitPrice: 999,
  reservedQty: 0,
  shippedQty: 0,
  cancelledQty: 0,
  returnedQty: 0,
  ...over,
});
const web = (...lines: Order["lines"]): Pick<Order, "id" | "number" | "lines"> => ({ id: "so1", number: "ENZ-100245", lines });
const EMBER = "sku-pace-tee-ember-m";

const run = (over: Partial<NewProductionOrderInput> = {}) => createProductionOrder(base(over), ctx);

describe("supply constants", () => {
  it("lists both modes with labels", () => {
    expect(SUPPLY_MODES).toEqual(["to-order", "to-stock"]);
    expect(SUPPLY_LABELS).toEqual({ "to-order": "Make to order", "to-stock": "Make to stock" });
  });
});

describe("make to stock", () => {
  it("is the default, stores no order id and keeps the old history text", () => {
    const r = run();
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.supply).toBe("to-stock");
    expect(r.patch).not.toHaveProperty("salesOrderId");
    expect(r.patch.history[0].text).toBe("sourcing planned production PRD-000001 for PO-IN-000224.");
  });
  it("ignores an order that is given", () => {
    const r = run({ supply: "to-stock", salesOrder: web(line(EMBER)) });
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.supply).toBe("to-stock");
    expect(r.patch).not.toHaveProperty("salesOrderId");
    expect(r.patch.history[0].text).not.toContain("ENZ-");
  });
});

describe("make to order", () => {
  it("stores the order id and says so in the history", () => {
    const r = run({ supply: "to-order", salesOrder: web(line(EMBER)) });
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.supply).toBe("to-order");
    expect(r.patch.salesOrderId).toBe("so1");
    expect(r.patch.history[0].text).toBe("sourcing planned production PRD-000001 for PO-IN-000224, made to order for ENZ-100245.");
    expect(ProductionOrderSchema.safeParse({ ...r.patch, id: "x", createdAt: "t", updatedAt: "t" }).success).toBe(true);
  });
  it("refuses with no order", () => {
    const r = run({ supply: "to-order" });
    expect(r).toEqual({ ok: false, error: "Choose the customer order this is made for." });
  });
  it("refuses when the matching line is fully cancelled or fully shipped", () => {
    const msg = "ENZ-100245 has no open pieces of this style and colour.";
    expect(run({ supply: "to-order", salesOrder: web(line(EMBER, { cancelledQty: 10 })) })).toEqual({ ok: false, error: msg });
    expect(run({ supply: "to-order", salesOrder: web(line(EMBER, { shippedQty: 10 })) })).toEqual({ ok: false, error: msg });
    expect(run({ supply: "to-order", salesOrder: web(line(EMBER, { cancelledQty: 4, shippedQty: 6 })) })).toEqual({ ok: false, error: msg });
  });
  it("accepts a partly shipped line with pieces left", () => {
    expect(run({ supply: "to-order", salesOrder: web(line(EMBER, { shippedQty: 9 })) }).ok).toBe(true);
  });
  it("refuses an order with only another colour or style", () => {
    const msg = "ENZ-100245 has no open pieces of this style and colour.";
    expect(run({ supply: "to-order", salesOrder: web(line("sku-pace-tee-sage-m")) })).toEqual({ ok: false, error: msg });
    expect(run({ supply: "to-order", salesOrder: web(line("sku-other-tee-ember-m")) })).toEqual({ ok: false, error: msg });
  });
  it("accepts when one of two matching lines is still open", () => {
    const r = run({ supply: "to-order", salesOrder: web(line(EMBER, { shippedQty: 10 }), line("sku-pace-tee-ember-s")) });
    expect(r.ok).toBe(true);
  });
});
