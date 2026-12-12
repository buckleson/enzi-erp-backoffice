// S-G.14 edges: UPI tender at the till — splits, demo refs, points, no change, expected amounts and closing.
import { describe, expect, it } from "vitest";
import type { Movement } from "../stock/ledger";
import type { Customer } from "./customer";
import type { CreditEntry } from "./store-credit";
import type { PointEntry } from "./loyalty";
import { CARD_DEMO_REF, UPI_DEMO_REF, planSale, type SaleContext, type SaleInput, type SalePlan } from "./pos-sale";
import { TENDER_METHODS, closeSession, expectedAmounts, reviewSession, type Amounts, type SessionSale, type TillSession } from "./till";

const AT = "2026-12-11T10:00:00.000Z";
let n = 0;
const stock = (skuId: string, qty: number): Movement => ({
  at: AT, locationId: "loc-bandra", state: "ready", ownerId: "co-in", kind: "opening", by: "sys", skuId, qty, id: `mv-${++n}`, createdAt: AT, updatedAt: AT,
});
const session: TillSession = { id: "ts1", storeId: "loc-bandra", openedAt: AT, openedBy: "A", float: 1000, status: "open" };
const memberOf = (tier: "member" | "founding"): Customer => ({
  id: "c1",
  phone: "+919820012345",
  addresses: [],
  member: { joinedAt: "2026-01-01", via: "store", otpVerifiedAt: "2026-01-01", tier, consent: { whatsapp: true, email: true }, preferredChannel: "whatsapp" },
});
const guest: Customer = { id: "c2", phone: "+919820012346", addresses: [] };
const earned = (points: number): PointEntry => ({ at: "2026-11-01", customerId: "c1", kind: "earn", points, ref: "old" });
const issued = (customerId: string, amount: number): CreditEntry => ({ at: "2026-11-01", customerId, kind: "issue", amount, ref: "cn" });

/** MRP 2999, member price 2299. */
const ctx = (over: Partial<SaleContext> = {}): SaleContext => ({
  session, styleOf: () => ({ mrp: 2999, memberPrice: 2299 }), ledger: [stock("s1", 5)], points: [], credit: [], ...over,
});
const sale = (over: Partial<SaleInput>): SaleInput => ({ id: "sale1", number: "BND/0001", at: AT, by: "A", lines: [{ skuId: "s1", qty: 1 }], tenders: [], ...over });
const ok = (r: SalePlan) => {
  if (!r.ok) throw new Error(r.error);
  return r;
};
const err = (r: SalePlan) => {
  if (r.ok) throw new Error("expected a refusal");
  return r.error;
};
const cash = (amount: number) => ({ method: "cash" as const, amount });
const card = (amount: number) => ({ method: "card" as const, amount });
const upi = (amount: number) => ({ method: "upi" as const, amount });
const credit = (amount: number) => ({ method: "store-credit" as const, amount });
const pts = (amount: number) => ({ method: "points" as const, amount });
const zero = Object.fromEntries(TENDER_METHODS.map((m) => [m, 0])) as Amounts;

describe("TENDER_METHODS", () => {
  it("lists UPI once, after card and before store credit", () => {
    expect(TENDER_METHODS).toEqual(["cash", "card", "upi", "store-credit", "points"]);
  });
});

describe("planSale: UPI splits", () => {
  it("UPI only, exactly the total: one tender with its demo ref, no change", () => {
    const r = ok(planSale(sale({ tenders: [upi(2999)] }), ctx()));
    expect(r.sale.tenders).toEqual([{ method: "upi", amount: 2999, ref: "DEMO-UPI-BND/0001" }]);
    expect(r.sale.changeGiven).toBe(0);
  });

  it("cash + UPI: cash over the total gives change from the cash, UPI kept as tendered", () => {
    const r = ok(planSale(sale({ tenders: [upi(1999), cash(1100)] }), ctx()));
    expect(r.sale.changeGiven).toBe(100);
    expect(r.sale.tenders).toEqual([cash(1100), { ...upi(1999), ref: "DEMO-UPI-BND/0001" }]);
  });

  it("cash + UPI where UPI alone covers the total: allowed while the over-payment fits in the cash (recorded behaviour)", () => {
    const r = ok(planSale(sale({ tenders: [upi(2999), cash(100)] }), ctx()));
    expect(r.sale.changeGiven).toBe(100);
  });

  it("cash + UPI over by more than the cash is refused (UPI cannot give change)", () => {
    expect(err(planSale(sale({ tenders: [upi(3000), cash(100)] }), ctx()))).toBe("Only cash can be over the total, so change cannot be given");
  });

  it("card + UPI: each keeps its own demo ref, tenders ordered as TENDER_METHODS", () => {
    const r = ok(planSale(sale({ tenders: [upi(999), card(2000)] }), ctx()));
    expect(r.sale.tenders).toEqual([
      { method: "card", amount: 2000, ref: CARD_DEMO_REF },
      { method: "upi", amount: 999, ref: `${UPI_DEMO_REF}-BND/0001` },
    ]);
    expect(r.sale.changeGiven).toBe(0);
  });

  it("UPI + store credit: credit spent, UPI tendered, guest earns nothing", () => {
    const r = ok(planSale(sale({ customer: guest, tenders: [credit(500), upi(2499)] }), ctx({ credit: [issued("c2", 500)] })));
    expect(r.sale.tenders.map((t) => t.method)).toEqual(["upi", "store-credit"]);
    expect(r.creditEntries).toHaveLength(1);
    expect(r.pointsEntries).toEqual([]);
  });

  it("UPI + store credit over the balance is refused", () => {
    expect(planSale(sale({ customer: guest, tenders: [credit(500.01), upi(2498.99)] }), ctx({ credit: [issued("c2", 500)] })).ok).toBe(false);
  });

  it("UPI over the total, alone or with card, is refused; by one paisa too", () => {
    expect(err(planSale(sale({ tenders: [upi(2999.01)] }), ctx()))).toMatch(/Only cash can be over/);
    expect(err(planSale(sale({ tenders: [upi(3500)] }), ctx()))).toMatch(/Only cash can be over/);
    expect(err(planSale(sale({ tenders: [card(2000), upi(1000)] }), ctx()))).toMatch(/Only cash can be over/);
  });

  it("UPI one paisa short is refused as not covering the total", () => {
    expect(err(planSale(sale({ tenders: [upi(2998.99)] }), ctx()))).toMatch(/do not cover/);
  });

  it.each([
    ["zero", 0],
    ["negative", -1],
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["3 decimals", 0.001],
  ])("a %s UPI amount is refused", (_, amount) => {
    expect(err(planSale(sale({ tenders: [cash(2999), upi(amount)] }), ctx()))).toBe("Enter each payment in rupees and paise above zero");
  });

  it("two UPI tenders collapse into one tender with one ref", () => {
    const r = ok(planSale(sale({ tenders: [upi(1000.5), upi(1998.5)] }), ctx()));
    expect(r.sale.tenders).toEqual([{ method: "upi", amount: 2999, ref: "DEMO-UPI-BND/0001" }]);
  });
});

describe("planSale: UPI demo ref", () => {
  it("is DEMO-UPI-<sale number>, one per sale, distinct across sales", () => {
    const a = ok(planSale(sale({ id: "a", number: "BD-R-0001", tenders: [upi(2999)] }), ctx()));
    const b = ok(planSale(sale({ id: "b", number: "BD-R-0002", tenders: [upi(2999)] }), ctx()));
    const refs = [a, b].map((r) => r.sale.tenders.find((t) => t.method === "upi")!.ref);
    expect(UPI_DEMO_REF).toBe("DEMO-UPI");
    expect(refs).toEqual(["DEMO-UPI-BD-R-0001", "DEMO-UPI-BD-R-0002"]);
    expect(new Set(refs).size).toBe(2);
  });

  it("follows the number, not the id", () => {
    const r = ok(planSale(sale({ id: "zzz", number: "KM-R-0042", tenders: [upi(2999)] }), ctx()));
    expect(r.sale.tenders[0].ref).toBe("DEMO-UPI-KM-R-0042");
  });

  it("cash, store credit and points carry no ref when paid alongside UPI", () => {
    const r = ok(planSale(sale({ customer: memberOf("member"), tenders: [cash(100), upi(1999), credit(100), pts(100)] }), ctx({ points: [earned(100)], credit: [issued("c1", 100)] })));
    for (const t of r.sale.tenders) expect("ref" in t, t.method).toBe(t.method === "upi");
  });
});

describe("planSale: points earned on UPI (like card)", () => {
  it("a member paying all by UPI earns as by card (2299 -> 22)", () => {
    const byUpi = ok(planSale(sale({ customer: memberOf("member"), tenders: [upi(2299)] }), ctx()));
    const byCard = ok(planSale(sale({ customer: memberOf("member"), tenders: [card(2299)] }), ctx()));
    expect(byUpi.pointsEntries).toEqual([{ at: "2026-12-11", customerId: "c1", kind: "earn", points: 22, ref: "sale1" }]);
    expect(byUpi.pointsEntries).toEqual(byCard.pointsEntries);
  });

  it("Founding on UPI doubles (22 x 2 = 44)", () => {
    expect(ok(planSale(sale({ customer: memberOf("founding"), tenders: [upi(2299)] }), ctx())).pointsEntries.map((e) => e.points)).toEqual([44]);
  });

  it("cash + card + UPI − change earn together; points and credit tenders do not earn", () => {
    // total 2299; cash 500 + card 1000 + UPI 699 + credit 100 + points 100 = 2399; change 100; earn on 500 + 1000 + 699 − 100 = 2099 -> 20
    const r = ok(
      planSale(
        sale({ customer: memberOf("member"), tenders: [cash(500), card(1000), upi(699), credit(100), pts(100)] }),
        ctx({ points: [earned(100)], credit: [issued("c1", 100)] }),
      ),
    );
    expect(r.sale.changeGiven).toBe(100);
    expect(r.pointsEntries.filter((e) => e.kind === "earn").map((e) => e.points)).toEqual([20]);
  });

  it("a guest paying by UPI earns nothing", () => {
    expect(ok(planSale(sale({ customer: guest, tenders: [upi(2999)] }), ctx())).pointsEntries).toEqual([]);
  });
});

describe("expectedAmounts with UPI", () => {
  const ses = (tenders: SessionSale["tenders"], changeGiven = 0, sessionId = "ts1"): SessionSale => ({ sessionId, tenders, changeGiven });

  it("UPI = the sum of UPI tenders; cash = float + cash − change, untouched by UPI", () => {
    const e = expectedAmounts(session, [ses([upi(1999), cash(1100)], 100), ses([upi(0.1)]), ses([upi(0.2)])]);
    expect(e).toEqual({ ...zero, cash: 1000 + 1100 - 100, upi: 1999.3 });
  });

  it("change never comes off UPI", () => {
    expect(expectedAmounts(session, [ses([upi(2999), cash(100)], 100)])).toEqual({ ...zero, cash: 1000, upi: 2999 });
  });

  it("another session's UPI does not count", () => {
    expect(expectedAmounts(session, [ses([upi(500)], 0, "other")])).toEqual({ ...zero, cash: 1000 });
  });

  it("a planned UPI sale feeds expectedAmounts", () => {
    const r = ok(planSale(sale({ tenders: [upi(1999), cash(1100)] }), ctx()));
    expect(expectedAmounts(session, [r.sale])).toEqual({ ...zero, cash: 2000, upi: 1999 });
  });
});

describe("closeSession with UPI", () => {
  const sales: SessionSale[] = [{ sessionId: "ts1", tenders: [cash(500), upi(1500)], changeGiven: 0 }];
  const { upi: _u, ...noUpi } = { ...zero, cash: 1500 };

  it("counted.upi missing: filled from expected, no difference, no reason; stored with upi", () => {
    const r = closeSession(session, sales, { counted: noUpi, at: "t1", by: "B" });
    if (!r.ok) throw new Error(r.error);
    expect(r.session.counted).toEqual({ ...zero, cash: 1500, upi: 1500 });
    expect(r.session.expected).toEqual({ ...zero, cash: 1500, upi: 1500 });
    expect(r.session).not.toHaveProperty("differenceReason");
  });

  it("counted.upi missing with no UPI sales: stored as 0", () => {
    const r = closeSession(session, [], { counted: { ...noUpi, cash: 1000 }, at: "t1", by: "B" });
    expect(r.ok && r.session.counted?.upi).toBe(0);
  });

  it("counted.upi given and different: a difference that needs a reason (recorded behaviour)", () => {
    expect(closeSession(session, sales, { counted: { ...noUpi, upi: 1499.99 }, at: "t1", by: "B" })).toEqual({ ok: false, error: "Counted and expected differ: give a reason" });
    const r = closeSession(session, sales, { counted: { ...noUpi, upi: 1400 }, at: "t1", by: "B", reason: "bank shows 1400" });
    if (!r.ok) throw new Error(r.error);
    expect(r.session.counted?.upi).toBe(1400);
    expect(r.session.differenceReason).toBe("bank shows 1400");
  });

  it("counted.upi given and equal: closes without a reason", () => {
    expect(closeSession(session, sales, { counted: { ...noUpi, upi: 1500 }, at: "t1", by: "B" }).ok).toBe(true);
  });

  it.each([
    ["negative", -1],
    ["3 decimals", 0.001],
    ["NaN", Number.NaN],
  ])("a %s counted.upi is refused", (_, v) => {
    expect(closeSession(session, sales, { counted: { ...noUpi, upi: v }, at: "t1", by: "B", reason: "x" })).toEqual({ ok: false, error: "Enter the counted upi in rupees and paise, zero or more" });
  });

  it("the cash difference ignores UPI: short cash needs a reason, UPI stays at expected", () => {
    expect(closeSession(session, sales, { counted: { ...noUpi, cash: 1300 }, at: "t1", by: "B" }).ok).toBe(false);
    const r = closeSession(session, sales, { counted: { ...noUpi, cash: 1300 }, at: "t1", by: "B", reason: "short 200" });
    if (!r.ok) throw new Error(r.error);
    expect(r.session.counted).toMatchObject({ cash: 1300, upi: 1500 });
  });

  it("does not add upi onto the caller's counted object", () => {
    const counted = Object.freeze({ ...noUpi });
    expect(closeSession(session, sales, { counted, at: "t1", by: "B" }).ok).toBe(true);
    expect("upi" in counted).toBe(false);
  });

  it("a session closed without counted.upi reviews, keeping upi", () => {
    const c = closeSession(session, sales, { counted: noUpi, at: "t1", by: "B" });
    if (!c.ok) throw new Error(c.error);
    const r = reviewSession(c.session, "ok", "F");
    if (!r.ok) throw new Error(r.error);
    expect(r.session).toMatchObject({ status: "reviewed", counted: { upi: 1500 }, expected: { upi: 1500 } });
  });
});
