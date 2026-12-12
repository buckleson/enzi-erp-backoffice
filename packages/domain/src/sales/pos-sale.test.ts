import { describe, expect, it } from "vitest";
import type { Movement, NewMovement } from "../stock/ledger";
import type { Customer } from "./customer";
import { planSale, priceSaleLines, type SaleContext } from "./pos-sale";
import type { Promotion } from "./promotion";
import type { TillSession } from "./till";

const AT = "2026-12-11T10:00:00.000Z";
const stamp = (m: NewMovement, n: number): Movement => ({ ...m, id: `mv-${n}`, createdAt: AT, updatedAt: AT });
const stock = (skuId: string, qty: number, locationId = "loc-bandra"): Movement =>
  stamp({ at: AT, skuId, locationId, state: "ready", ownerId: "co-in", qty, kind: "opening", by: "sys" }, Math.random());
const session: TillSession = { id: "ts1", storeId: "loc-bandra", openedAt: AT, openedBy: "A", float: 1000, status: "open" };
const member = (tier: "member" | "founding"): Customer => ({
  id: "c1", phone: "+919820012345", addresses: [],
  member: { joinedAt: "2026-01-01", via: "store", otpVerifiedAt: "2026-01-01", tier, consent: { whatsapp: true, email: true }, preferredChannel: "whatsapp" },
});
const guest: Customer = { id: "c2", phone: "+919820012346", addresses: [] };
const ctx = (over: Partial<SaleContext> = {}): SaleContext => ({
  session,
  styleOf: () => ({ mrp: 2999, memberPrice: 2299 }),
  ledger: [stock("s1", 5)],
  points: [],
  credit: [],
  ...over,
});
const base = { id: "sale1", number: "BND/0001", at: AT, by: "A" };

describe("planSale", () => {
  it("sells at MRP for a guest, whole pieces out of ready, owner co-in", () => {
    const r = planSale({ ...base, lines: [{ skuId: "s1", qty: 2 }], tenders: [{ method: "cash", amount: 6000 }], customer: guest }, ctx());
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines[0].unitPrice).toBe(2999);
    expect(r.sale.changeGiven).toBe(2);
    expect(r.movements).toHaveLength(1);
    expect(r.movements[0]).toMatchObject({ kind: "sale", state: "ready", qty: -2, ownerId: "co-in", locationId: "loc-bandra" });
    expect(r.pointsEntries).toEqual([]);
  });

  it("uses the member price and earns on cash + card only, Founding at 2x", () => {
    const r = planSale(
      { ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "card", amount: 2299 }], customer: member("founding") },
      ctx(),
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines[0].unitPrice).toBe(2299);
    expect(r.sale.tenders[0].ref).toBe("DEMO-APPROVED");
    expect(r.pointsEntries).toEqual([{ at: "2026-12-11", customerId: "c1", kind: "earn", points: 44, ref: "sale1" }]);
  });

  it("splits cash and UPI, storing a demo UPI reference on the sale", () => {
    const r = planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "cash", amount: 1000 }, { method: "upi", amount: 1999 }], customer: guest }, ctx());
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.tenders).toEqual([
      { method: "cash", amount: 1000 },
      { method: "upi", amount: 1999, ref: "DEMO-UPI-BND/0001" },
    ]);
    expect(r.sale.changeGiven).toBe(0);
  });

  it("does not let UPI give change", () => {
    const r = planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "upi", amount: 3500 }] }, ctx());
    expect(r.ok).toBe(false);
  });

  it("refuses payments that do not cover the total", () => {
    const r = planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "cash", amount: 100 }] }, ctx());
    expect(r.ok).toBe(false);
  });

  it("refuses points or credit without a customer or beyond the balance", () => {
    const line = [{ skuId: "s1", qty: 1 }];
    expect(planSale({ ...base, lines: line, tenders: [{ method: "points", amount: 2999 }] }, ctx()).ok).toBe(false);
    expect(planSale({ ...base, lines: line, tenders: [{ method: "store-credit", amount: 2999 }], customer: guest }, ctx()).ok).toBe(false);
    const r = planSale({ ...base, lines: line, tenders: [{ method: "points", amount: 2299 }], customer: member("member") }, ctx());
    expect(r.ok).toBe(false);
  });

  it("pays with points and credit, earning nothing on them", () => {
    const r = planSale(
      { ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "points", amount: 299 }, { method: "store-credit", amount: 2000 }], customer: member("member") },
      ctx({
        points: [{ at: "2026-11-01", customerId: "c1", kind: "earn", points: 500, ref: "x" }],
        credit: [{ at: "2026-11-01", customerId: "c1", kind: "issue", amount: 2000, ref: "r" }],
      }),
    );
    if (!r.ok) throw new Error(r.error);
    expect(r.pointsEntries.map((e) => e.kind)).toEqual(["redeem"]);
    expect(r.creditEntries).toHaveLength(1);
  });

  it("refuses when short of stock, and ignores online-buffer (all ready is sellable) and other stores", () => {
    const l = [{ skuId: "s1", qty: 5 }];
    const t = [{ method: "cash" as const, amount: 20000 }];
    expect(planSale({ ...base, lines: l, tenders: t, customer: guest }, ctx()).ok).toBe(true);
    const r = planSale({ ...base, lines: [{ skuId: "s1", qty: 6 }], tenders: [{ method: "cash", amount: 20000 }] }, ctx({ ledger: [stock("s1", 5), stock("s1", 9, "loc-pune")] }));
    expect(r).toMatchObject({ ok: false });
    expect(!r.ok && r.error).toMatch(/Not enough stock/);
  });

  it("needs an open session", () => {
    const l = [{ skuId: "s1", qty: 1 }];
    const t = [{ method: "cash" as const, amount: 3000 }];
    expect(planSale({ ...base, lines: l, tenders: t }, ctx({ session: undefined })).ok).toBe(false);
    expect(planSale({ ...base, lines: l, tenders: t }, ctx({ session: { ...session, status: "closed" } })).ok).toBe(false);
  });
});

describe("planSale offers and early access", () => {
  const promo = (o: Partial<Promotion> & Pick<Promotion, "id" | "kind" | "pct">): Promotion => ({ name: o.id, styleCodes: [], startsOn: "2026-12-01", endsOn: "2026-12-31", ...o });
  const enzi10 = promo({ id: "p1", kind: "code", pct: 10, code: "ENZI10" });
  const sell = (over: Record<string, unknown>, c: Partial<SaleContext> = {}) =>
    planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "cash", amount: 3000 }], customer: guest, ...over }, ctx({ promotions: [enzi10], ...c }));

  it("prices a line with a valid code on the net, keeping the MRP and the offer", () => {
    const r = sell({ code: " enzi10 " });
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines[0]).toMatchObject({ unitPrice: 2699.1, listPrice: 2999, promotionId: "p1" });
    expect(r.sale.changeGiven).toBe(300.9);
  });

  it("gives no discount and a sentence for a wrong or expired code", () => {
    const wrong = priceSaleLines([{ skuId: "s1", qty: 1 }], { at: AT, code: "NOPE" }, ctx({ promotions: [enzi10] }));
    expect(wrong).toMatchObject({ ok: true, discount: 0, codeError: expect.stringContaining("NOPE") });
    const late = priceSaleLines([{ skuId: "s1", qty: 1 }], { at: AT, code: "ENZI10" }, ctx({ promotions: [enzi10], today: "2027-01-01" }));
    expect(late).toMatchObject({ discount: 0, codeError: expect.any(String) });
    const r = sell({ code: "NOPE" });
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines[0]).toEqual({ skuId: "s1", qty: 1, unitPrice: 2999 });
  });

  it("never stacks a drop on the member price: the lower of the two wins, and the struck price is the MRP", () => {
    const drop = promo({ id: "pd", kind: "price-drop", pct: 20 }); // 2999 -> 2399.2, above the member price 2299
    const m = (ps: Promotion[]) => planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "cash", amount: 3000 }], customer: member("member") }, ctx({ promotions: ps }));
    const above = m([drop]);
    if (!above.ok) throw new Error(above.error);
    expect(above.sale.lines[0]).toEqual({ skuId: "s1", qty: 1, unitPrice: 2299 });
    const deep = m([promo({ id: "pd2", kind: "price-drop", pct: 30 })]); // 2099.3 beats 2299
    if (!deep.ok) throw new Error(deep.error);
    expect(deep.sale.lines[0]).toMatchObject({ unitPrice: 2099.3, listPrice: 2999, promotionId: "pd2" });
  });

  it("applies a birthday member offer only in the birthday month", () => {
    const b = promo({ id: "pb", kind: "member", pct: 30, birthday: true });
    const withBirthday = (bd: string): Customer => ({ ...member("member"), member: { ...member("member").member!, birthday: bd } });
    const r = planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "cash", amount: 3000 }], customer: withBirthday("12-30") }, ctx({ promotions: [b] }));
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines[0]).toMatchObject({ unitPrice: 2099.3, promotionId: "pb" });
    const other = planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "cash", amount: 3000 }], customer: withBirthday("03-02") }, ctx({ promotions: [b] }));
    if (!other.ok) throw new Error(other.error);
    expect(other.sale.lines[0].promotionId).toBeUndefined();
  });

  it("refuses a non-member a style inside its early-access window, naming the date; a member may buy", () => {
    const early = { styleOf: () => ({ mrp: 2999, memberPrice: 2299, code: "t", launchOn: "2026-12-12" }) };
    const g = sell({}, early);
    expect(g).toMatchObject({ ok: false, error: expect.stringContaining("2026-12-12") });
    const m = planSale({ ...base, lines: [{ skuId: "s1", qty: 1 }], tenders: [{ method: "cash", amount: 3000 }], customer: member("member") }, ctx(early));
    expect(m.ok).toBe(true);
  });
});

describe("code scope and early-access wording", () => {
  const tees = { id: "pt", name: "pt", kind: "code" as const, pct: 10, code: "TEES10", styleCodes: ["tee"], startsOn: "2026-12-01", endsOn: "2026-12-31" };
  it("says a live code does not apply when no basket style matches, and still sells at the normal price", () => {
    const r = priceSaleLines([{ skuId: "s1", qty: 1 }], { at: AT, code: "tees10" }, ctx({ promotions: [tees], styleOf: () => ({ mrp: 100, code: "hoodie" }) }));
    expect(r).toMatchObject({ ok: true, discount: 0, codeError: "Code TEES10 doesn't apply to these items." });
  });
  it("names the early-access item as style, colour and size", () => {
    const r = priceSaleLines([{ skuId: "sku-pace-tee-ember-m", qty: 1 }], { at: AT }, ctx({ styleOf: () => ({ mrp: 100, name: "Pace Tee", colours: [{ code: "ember", name: "Ember", swatch: "x" }], launchOn: "2026-12-20" }) }));
    expect(r).toMatchObject({ ok: false, error: "Pace Tee · Ember · M launches on 2026-12-20; until then only members can buy it" });
  });
});
