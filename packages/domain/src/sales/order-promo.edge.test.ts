import { describe, expect, it } from "vitest";
import type { Movement, NewMovement } from "../stock/ledger";
import type { Customer } from "./customer";
import { refund, requestReturn, type CustomerReturn, type ReturnOrder } from "./customer-return";
import { splitGst } from "./gst";
import { OrderLineSchema, OrderSchema, reserve } from "./order";
import { applyPromotions, type Promotion } from "./promotion";
import { confirmPicked, createShipment, packShipment, type Shipment } from "./shipment";

const AT = "2026-12-11T10:00:00.000Z";
const ctx = { at: AT, by: "Neha" };
const rctx = { at: AT, today: "2026-12-11", by: "Neha" };
const ok = <T extends { ok: boolean }>(r: T) => {
  if (!r.ok) throw new Error((r as never as { error: string }).error);
  return r as Extract<T, { ok: true }>;
};
let n = 0;
const stamp = (m: NewMovement): Movement => ({ ...m, id: `mv-${++n}`, createdAt: AT, updatedAt: AT });
const stock = (skuId: string, qty: number): Movement =>
  stamp({ at: AT, skuId, locationId: "loc-bhiwandi", state: "ready", ownerId: "co-in", qty, kind: "opening", by: "sys" });
const paise = (x: number) => Math.abs(x * 100 - Math.round(x * 100)) < 1e-6;

const B2G1: Promotion = { id: "p-b2g1", name: "B2G1", kind: "buy-x-get-y", pct: 100, buyQty: 2, getQty: 1, styleCodes: ["tee"], startsOn: "2026-12-01", endsOn: "2027-01-31" };
const DROP: Promotion = { id: "p-drop", name: "Drop", kind: "price-drop", pct: 60, styleCodes: ["jacket"], startsOn: "2026-12-01", endsOn: "2027-01-31" };

/** Net order lines from applyPromotions, stored the way useCreateOrder stores them. */
function netLines(lines: { skuId: string; styleCode: string; qty: number; listPrice: number }[], promos: Promotion[]) {
  return applyPromotions(lines, promos, { today: "2026-12-11" }).lines.map((l) => ({
    skuId: l.skuId,
    qty: l.qty,
    unitPrice: l.unitPrice,
    ...(l.unitPrice < l.listPrice ? { listPrice: l.listPrice } : {}),
    ...(l.promotionId ? { promotionId: l.promotionId } : {}),
    reservedQty: 0,
    shippedQty: 0,
    cancelledQty: 0,
    returnedQty: 0,
  }));
}

function packedInvoiceSource(lines: ReturnType<typeof netLines>, stateCode: string) {
  let ledger: Movement[] = lines.map((l) => stock(l.skuId, 50));
  const base = { id: "o1", number: "ENZ-100500", shipTo: { name: "A", line: "x", city: "Pune", stateCode, pin: "411001" }, lines };
  const r = ok(reserve(base, ledger, ctx));
  ledger = [...ledger, ...r.movements.map(stamp)];
  const order = { ...base, lines: r.patch.lines };
  const s = ok(createShipment(order, lines.map((l) => ({ skuId: l.skuId, qty: l.qty })), [], ledger, { ...ctx, id: "sh1", number: "SHP-000001" })).shipment;
  const picked: Shipment = { ...s, ...ok(confirmPicked(s, ctx)).patch };
  return ok(packShipment(picked, order, ctx)).invoiceSource!;
}

describe("order schema - promotion fields", () => {
  const line = { skuId: "s1", qty: 1, unitPrice: 900, reservedQty: 0, shippedQty: 0, cancelledQty: 0, returnedQty: 0 };
  it("an old line without listPrice/promotionId still parses; a free line (unitPrice 0) parses", () => {
    expect(OrderLineSchema.safeParse(line).success).toBe(true);
    expect(OrderLineSchema.safeParse({ ...line, unitPrice: 0, listPrice: 2499, promotionId: "p" }).success).toBe(true);
  });
  it("refuses an empty promotion id and a negative list price; listPrice 0 is the boundary", () => {
    expect(OrderLineSchema.safeParse({ ...line, promotionId: "" }).success).toBe(false);
    expect(OrderLineSchema.safeParse({ ...line, listPrice: -0.01 }).success).toBe(false);
    expect(OrderLineSchema.safeParse({ ...line, listPrice: 0 }).success).toBe(true);
  });
  it("promoCode is optional and never an empty string", () => {
    const promoCode = OrderSchema.shape.promoCode;
    expect(promoCode.safeParse(undefined).success).toBe(true);
    expect(promoCode.safeParse("ENZI10").success).toBe(true);
    expect(promoCode.safeParse("").success).toBe(false);
  });
});

describe("buy X get Y net prices - whole paise and the saving identity", () => {
  it("across three sizes of the same style the saving equals sum((list - unit) x qty) and every price is whole paise", () => {
    const lines = [
      { skuId: "tee-s", styleCode: "tee", qty: 1, listPrice: 2299 },
      { skuId: "tee-m", styleCode: "tee", qty: 1, listPrice: 2299 },
      { skuId: "tee-l", styleCode: "tee", qty: 1, listPrice: 2299 },
    ];
    const r = applyPromotions(lines, [B2G1], { today: "2026-12-11" });
    const saved = r.lines.reduce((s, l) => s + (l.listPrice - l.unitPrice) * l.qty, 0);
    expect(Math.round(saved * 100)).toBe(Math.round(r.discount * 100));
    expect(Math.round(r.discount * 100)).toBe(229900);
    for (const l of r.lines) expect(paise(l.unitPrice)).toBe(true);
    expect(paise(r.discount)).toBe(true);
  });
  it("qty edited after applying: 2 pieces get nothing, 3 get one free, 5 still one, 6 get two", () => {
    const at = (qty: number) => applyPromotions([{ skuId: "tee-m", styleCode: "tee", qty, listPrice: 2499 }], [B2G1], { today: "2026-12-11" }).discount;
    expect(at(2)).toBe(0);
    expect(at(3)).toBe(2499);
    expect(at(5)).toBe(2499);
    expect(at(6)).toBe(4998);
  });
});

describe("GST tax invoice at pack uses the net line price", () => {
  it("intra-state (MH -> MH): CGST + SGST on the net price, taxable + tax = net", () => {
    const lines = netLines([{ skuId: "tee-m", styleCode: "tee", qty: 3, listPrice: 2499 }], [B2G1]);
    const src = packedInvoiceSource(lines, "MH");
    expect(src.lines).toEqual([{ skuId: "tee-m", qty: 3, unitPrice: 1666 }]);
    const g = splitGst(src.lines[0].unitPrice, "6109", "MH", "MH");
    expect(g.igst).toBe(0);
    expect(Math.round((g.cgst + g.sgst) * 100)).toBe(Math.round(g.tax * 100));
    expect(Math.round((g.taxable + g.tax) * 100)).toBe(166600);
  });
  it("inter-state (MH -> KA): IGST on the net price", () => {
    const lines = netLines([{ skuId: "tee-m", styleCode: "tee", qty: 3, listPrice: 2499 }], [B2G1]);
    const src = packedInvoiceSource(lines, "KA");
    const g = splitGst(src.lines[0].unitPrice, "6109", "KA", "MH");
    expect(g.cgst + g.sgst).toBe(0);
    expect(g.igst).toBe(g.tax);
    expect(Math.round((g.taxable + g.tax) * 100)).toBe(166600);
  });
  it("a discount that brings a piece under the apparel 5% limit is taxed at 5% on the net price", () => {
    const lines = netLines([{ skuId: "jacket-m", styleCode: "jacket", qty: 1, listPrice: 5999 }], [DROP]);
    expect(lines[0]).toMatchObject({ unitPrice: 2399.6, listPrice: 5999, promotionId: "p-drop" });
    const src = packedInvoiceSource(lines, "MH");
    expect(splitGst(src.lines[0].unitPrice, "6201", "MH", "MH").rate).toBe(5);
    expect(splitGst(5999, "6201", "MH", "MH").rate).toBe(18);
  });
  it("an old order line without the fields packs at its unit price as before", () => {
    const old = [{ skuId: "tee-m", qty: 2, unitPrice: 2499, reservedQty: 0, shippedQty: 0, cancelledQty: 0, returnedQty: 0 }];
    expect(packedInvoiceSource(old, "MH").lines).toEqual([{ skuId: "tee-m", qty: 2, unitPrice: 2499 }]);
  });
});

describe("return of a buy X get Y order credits the stored net price", () => {
  const customer: Customer = { id: "c1", phone: "+919820012345", addresses: [] };
  const sku = () => ({ hsn: "6109", description: "Pace Tee" });
  const shipped = (lines: ReturnType<typeof netLines>): ReturnOrder => {
    const ls = lines.map((l) => ({ ...l, shippedQty: l.qty }));
    const amount = Math.round(ls.reduce((s, l) => s + l.qty * l.unitPrice, 0) * 100) / 100;
    return { id: "o1", number: "ENZ-100500", customerId: "c1", lines: ls, payment: { method: "upi", gatewayRef: "DEMO-PAY-1", paidAt: AT, amount, storeCredit: 0, points: 0 } };
  };
  const refundOf = (o: ReturnOrder, ret: { skuId: string; qty: number }[]) => {
    const r = ok(requestReturn(o, { id: "r1", lines: ret.map((x) => ({ ...x, reason: "defect" as const })), deliveredOn: "2026-12-08" }, rctx)).ret;
    return ok(refund(o, { ...r, status: "inspected" } as CustomerReturn, { earlier: [], points: [], customer, sku }, rctx));
  };

  it("one piece back from 3-for-2 credits that piece at its net price, not the list price", () => {
    const o = shipped(netLines([{ skuId: "tee-m", styleCode: "tee", qty: 3, listPrice: 2499 }], [B2G1]));
    const x = refundOf(o, [{ skuId: "tee-m", qty: 1 }]);
    expect(x.creditNoteLines).toEqual([{ skuId: "tee-m", hsn: "6109", description: "Pace Tee", qty: 1, unitPrice: 1666 }]);
    expect(x.amount).toBe(1666);
  });
  it("one size back from a BxGy spread over three sizes credits that size's own stored price", () => {
    const o = shipped(netLines(["s", "m", "l"].map((z) => ({ skuId: `tee-${z}`, styleCode: "tee", qty: 1, listPrice: 2299 })), [B2G1]));
    const lPrice = o.lines.find((l) => l.skuId === "tee-l")!.unitPrice;
    const x = refundOf(o, [{ skuId: "tee-l", qty: 1 }]);
    expect(x.creditNoteLines[0].unitPrice).toBe(lPrice);
    expect(x.amount).toBe(lPrice);
  });
  it("a full return of a BxGy order credits no more than was paid, on the credit note too", () => {
    const o = shipped(netLines(["s", "m", "l"].map((z) => ({ skuId: `tee-${z}`, styleCode: "tee", qty: 1, listPrice: 2299 })), [B2G1]));
    const x = refundOf(o, o.lines.map((l) => ({ skuId: l.skuId, qty: 1 })));
    const noteTotal = Math.round(x.creditNoteLines.reduce((s, l) => s + l.qty * l.unitPrice, 0) * 100);
    expect(noteTotal).toBe(Math.round(o.payment.amount * 100));
    expect(x.amount).toBe(o.payment.amount);
  });
});
