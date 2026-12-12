// S-G.8 edges: priceSaleLines / planSale with offers and early access (ADR-037). No manual discount exists.
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { Movement } from "../stock/ledger";
import type { Customer } from "./customer";
import { planSale, priceSaleLines, type SaleContext, type SaleInput } from "./pos-sale";
import type { Promotion } from "./promotion";
import type { TillSession } from "./till";

const AT = "2026-12-11T06:30:00.000Z"; // 12:00 IST
const TODAY = "2026-12-11";
let n = 0;
const stock = (skuId: string, qty = 20): Movement => ({
  at: AT, skuId, locationId: "loc-bandra", state: "ready", ownerId: "co-in", qty, kind: "opening", by: "sys",
  id: `mv-${++n}`, createdAt: AT, updatedAt: AT,
});
const session: TillSession = { id: "ts1", storeId: "loc-bandra", openedAt: AT, openedBy: "A", float: 1000, status: "open" };
const memberOf = (birthday?: string): Customer => ({
  id: "c1", phone: "+919820012345", addresses: [],
  member: { joinedAt: "2026-01-01", via: "store", otpVerifiedAt: "2026-01-01", tier: "member", consent: { whatsapp: true, email: true }, preferredChannel: "whatsapp", ...(birthday ? { birthday } : {}) },
});
const guest: Customer = { id: "c2", phone: "+919820012346", addresses: [] };

// Pace Tee: MRP 2499, member 2299 (the seeded figures). Hoodie: MRP 4499, member 3999.
const TEE = { mrp: 2499, memberPrice: 2299, code: "pace-tee" };
const HOODIE = { mrp: 4499, memberPrice: 3999, code: "shift-hoodie" };
const SOCKS = { mrp: 699, code: "grip-socks" };
const STYLE: Record<string, typeof TEE | typeof HOODIE | typeof SOCKS> = { "tee-s": TEE, "tee-m": TEE, "tee-l": TEE, hoodie: HOODIE, socks: SOCKS };

const promo = (o: Partial<Promotion> & Pick<Promotion, "id" | "kind" | "pct">): Promotion => ({ name: o.id, styleCodes: [], startsOn: "2026-12-01", endsOn: "2027-01-31", ...o });
const ENZI10 = promo({ id: "promo-enzi10", kind: "code", pct: 10, code: "ENZI10" });
const B2G1 = promo({ id: "promo-tees-b2g1", kind: "buy-x-get-y", pct: 100, buyQty: 2, getQty: 1, styleCodes: ["pace-tee"] });

const ctx = (over: Partial<SaleContext> = {}): SaleContext => ({
  session,
  styleOf: (id) => STYLE[id],
  promotions: [ENZI10, B2G1],
  today: TODAY,
  ledger: Object.keys(STYLE).map((k) => stock(k)),
  points: [],
  credit: [],
  ...over,
});
const price = (lines: { skuId: string; qty: number }[], i: { customer?: Customer; code?: string } = {}, c: Partial<SaleContext> = {}) => {
  const r = priceSaleLines(lines, { at: AT, ...i }, ctx(c));
  if (!r.ok) throw new Error(r.error);
  return r;
};
const plan = (i: Partial<SaleInput>, c: Partial<SaleContext> = {}) =>
  planSale({ id: "sale1", number: "BND/0001", at: AT, by: "A", lines: [{ skuId: "tee-s", qty: 1 }], tenders: [{ method: "cash", amount: 100_000 }], ...i }, ctx(c));
const totalOf = (lines: { unitPrice: number; qty: number }[]) => Math.round(lines.reduce((s, l) => s + l.unitPrice * l.qty, 0) * 100) / 100;

describe("pricing rule: member price vs offers never stack", () => {
  it("member + a 20% price drop: the drop is on MRP (1999.2), beats the member price 2299, and is never 2299 x 0.8", () => {
    const r = price([{ skuId: "tee-s", qty: 1 }], { customer: memberOf() }, { promotions: [promo({ id: "pd", kind: "price-drop", pct: 20 })] });
    expect(r.lines[0]).toEqual({ skuId: "tee-s", qty: 1, unitPrice: 1999.2, listPrice: 2499, promotionId: "pd" });
    expect(r.lines[0]!.unitPrice).not.toBe(1839.2);
  });

  it("member price below the offer: member price, no listPrice, no promotionId, discount 0", () => {
    const r = price([{ skuId: "tee-s", qty: 1 }], { customer: memberOf(), code: "ENZI10" }); // ENZI10 -> 2249.1 vs 2299: offer wins
    expect(r.lines[0]).toMatchObject({ unitPrice: 2249.1, listPrice: 2499, promotionId: "promo-enzi10" });
    const h = price([{ skuId: "hoodie", qty: 1 }], { customer: memberOf(), code: "ENZI10" }); // 4049.1 vs 3999: member wins
    expect(h.lines[0]).toEqual({ skuId: "hoodie", qty: 1, unitPrice: 3999 });
    expect(h.discount).toBe(0);
    expect(h.codeError).toBeUndefined(); // a valid code that loses to the member price is not an error
  });

  it("a tie between member price and ENZI10 goes to the member price", () => {
    const tie = { mrp: 2999, memberPrice: 2699.1, code: "tie" };
    const r = price([{ skuId: "x", qty: 2 }], { customer: memberOf(), code: "enzi10" }, { styleOf: () => tie });
    expect(r.lines[0]).toEqual({ skuId: "x", qty: 2, unitPrice: 2699.1 });
    expect(r.discount).toBe(0);
  });

  it("a guest never gets the member price, even with no offers", () => {
    const r = price([{ skuId: "tee-s", qty: 1 }], { customer: guest }, { promotions: [] });
    expect(r.lines[0]).toEqual({ skuId: "tee-s", qty: 1, unitPrice: 2499 });
  });

  it("promotions undefined: plain MRP / member price, no codeError for an empty code", () => {
    const r = priceSaleLines([{ skuId: "tee-s", qty: 1 }], { at: AT, code: "" }, { styleOf: (id) => STYLE[id], today: TODAY });
    expect(r).toEqual({ ok: true, lines: [{ skuId: "tee-s", qty: 1, unitPrice: 2499 }], discount: 0 });
  });
});

describe("pricing rule: Buy 2 get 1 free on tees", () => {
  it("2 tees: no free piece, MRP for a guest, member price for a member", () => {
    expect(price([{ skuId: "tee-s", qty: 2 }]).lines[0]).toEqual({ skuId: "tee-s", qty: 2, unitPrice: 2499 });
    expect(price([{ skuId: "tee-s", qty: 2 }], { customer: memberOf() }).lines[0]).toEqual({ skuId: "tee-s", qty: 2, unitPrice: 2299 });
  });

  it.each([
    [3, 1666, 4998],
    [4, 1874.25, 7497],
    [5, 1999.2, 9996],
    [6, 1666, 9996],
  ])("%i tees of one size: unit %d, basket %d (one free per three)", (qty, unit, total) => {
    const r = price([{ skuId: "tee-s", qty }]);
    expect(r.lines[0]).toMatchObject({ unitPrice: unit, listPrice: 2499, promotionId: "promo-tees-b2g1" });
    expect(totalOf(r.lines)).toBe(total);
    expect(r.discount).toBe(Math.round((2499 * qty - total) * 100) / 100);
  });

  it("3 tees in mixed sizes: one free in total, the free value spread, the basket is exactly two MRPs", () => {
    const r = price([{ skuId: "tee-s", qty: 1 }, { skuId: "tee-m", qty: 1 }, { skuId: "tee-l", qty: 1 }]);
    expect(totalOf(r.lines)).toBe(4998);
    expect(r.lines.every((l) => l.promotionId === "promo-tees-b2g1" && l.listPrice === 2499)).toBe(true);
    expect(r.discount).toBe(2499);
  });

  it("2 tees + a hoodie + socks: the hoodie does not count towards the third tee; others at MRP", () => {
    const r = price([{ skuId: "tee-s", qty: 1 }, { skuId: "tee-m", qty: 1 }, { skuId: "hoodie", qty: 1 }, { skuId: "socks", qty: 1 }]);
    expect(r.lines.map((l) => l.unitPrice)).toEqual([2499, 2499, 4499, 699]);
    expect(r.lines.some((l) => l.promotionId)).toBe(false);
    expect(r.discount).toBe(0);
  });

  it("3 tees + a hoodie for a member: tees on the offer (1666 < 2299), hoodie at member price", () => {
    const r = price([{ skuId: "tee-s", qty: 2 }, { skuId: "tee-m", qty: 1 }, { skuId: "hoodie", qty: 1 }], { customer: memberOf() });
    expect(totalOf(r.lines.slice(0, 2))).toBe(4998);
    expect(r.lines[2]).toEqual({ skuId: "hoodie", qty: 1, unitPrice: 3999 });
  });

  it("BxGy and member price on the same line: the member price wins when the offer gives less (2 + 1 at 30% off)", () => {
    const weak = promo({ id: "b2g1-30", kind: "buy-x-get-y", pct: 30, buyQty: 2, getQty: 1, styleCodes: ["pace-tee"] }); // 3 tees: 7497 - 749.7 = 6747.3 -> 2249.1 each
    const m = price([{ skuId: "tee-s", qty: 3 }], { customer: memberOf() }, { promotions: [weak] });
    expect(m.lines[0]).toMatchObject({ unitPrice: 2249.1, promotionId: "b2g1-30" });
    const weaker = promo({ id: "b2g1-10", kind: "buy-x-get-y", pct: 10, buyQty: 2, getQty: 1, styleCodes: ["pace-tee"] }); // 2415.7 > 2299
    expect(price([{ skuId: "tee-s", qty: 3 }], { customer: memberOf() }, { promotions: [weaker] }).lines[0]).toEqual({ skuId: "tee-s", qty: 3, unitPrice: 2299 });
  });

  it("planSale merges the same tee typed on two lines before the offer: 1 + 2 = 3 tees, one free", () => {
    const r = plan({ lines: [{ skuId: "tee-s", qty: 1 }, { skuId: "tee-s", qty: 2 }], tenders: [{ method: "card", amount: 4998 }] });
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines).toEqual([{ skuId: "tee-s", qty: 3, unitPrice: 1666, listPrice: 2499, promotionId: "promo-tees-b2g1" }]);
  });
});

describe("codes", () => {
  it.each(["ENZI10", "enzi10", "Enzi10", "  ENZI10  ", "\tenzi10\n"])("%j is ENZI10", (code) => {
    const r = price([{ skuId: "hoodie", qty: 1 }], { code });
    expect(r.lines[0]).toMatchObject({ unitPrice: 4049.1, promotionId: "promo-enzi10" });
    expect(r.codeError).toBeUndefined();
  });

  it.each(["ENZI 10", "ENZI1O", "ENZI100", "promo-enzi10", "ENZI10 WELCOME CODE"])("%j is a wrong code: no discount, a sentence naming it, the sale goes through", (code) => {
    const r = price([{ skuId: "hoodie", qty: 1 }], { code });
    expect(r.lines[0]).toEqual({ skuId: "hoodie", qty: 1, unitPrice: 4499 });
    expect(r.codeError).toBe(`The code ${code.trim()} is not valid today, so no discount was applied`);
    const p = plan({ lines: [{ skuId: "hoodie", qty: 1 }], tenders: [{ method: "card", amount: 4499 }], code });
    expect(p.ok).toBe(true);
  });

  it.each(["", "   "])("blank code %j: no discount and no error", (code) => {
    const r = price([{ skuId: "hoodie", qty: 1 }], { code });
    expect(r.codeError).toBeUndefined();
    expect(r.lines[0]!.unitPrice).toBe(4499);
  });

  it("the code's date window is inclusive on both ends", () => {
    const win = promo({ id: "w", kind: "code", pct: 10, code: "WIN", startsOn: "2026-12-11", endsOn: "2026-12-12" });
    const at = (today: string) => price([{ skuId: "hoodie", qty: 1 }], { code: "WIN" }, { promotions: [win], today });
    expect(at("2026-12-10").codeError).toBeDefined();
    expect(at("2026-12-11").codeError).toBeUndefined();
    expect(at("2026-12-12").lines[0]!.promotionId).toBe("w");
    expect(at("2026-12-13")).toMatchObject({ discount: 0, codeError: expect.stringContaining("WIN") });
  });

  it("ENZI10 + BxGy in one basket: one offer per line, the best for each", () => {
    const r = price([{ skuId: "tee-s", qty: 3 }, { skuId: "hoodie", qty: 1 }], { code: "enzi10" });
    expect(r.lines[0]).toMatchObject({ unitPrice: 1666, promotionId: "promo-tees-b2g1" }); // 1666 < 2249.1
    expect(r.lines[1]).toMatchObject({ unitPrice: 4049.1, promotionId: "promo-enzi10" });
    expect(r.codeError).toBeUndefined();
    expect(r.discount).toBe(2499 + 449.9);
  });

  describe("a live code scoped to other styles", () => {
    const TEES10 = promo({ id: "t10", kind: "code", pct: 10, code: "TEES10", styleCodes: ["pace-tee"] });
    const p = (lines: { skuId: string; qty: number }[], code: string, extra: Promotion[] = []) => price(lines, { code }, { promotions: [TEES10, ...extra] });

    it.each(["TEES10", " tees10 ", "Tees10"])("%j on a hoodie only: normal price and the doesn't-apply sentence with the stored code", (code) => {
      const r = p([{ skuId: "hoodie", qty: 1 }], code);
      expect(r.lines[0]).toEqual({ skuId: "hoodie", qty: 1, unitPrice: 4499 });
      expect(r.discount).toBe(0);
      expect(r.codeError).toBe("Code TEES10 doesn't apply to these items.");
    });

    it("one matching item in the basket is enough: no error, only the tee is discounted", () => {
      const r = p([{ skuId: "hoodie", qty: 1 }, { skuId: "tee-s", qty: 1 }], "TEES10");
      expect(r.codeError).toBeUndefined();
      expect(r.lines.map((l) => l.unitPrice)).toEqual([4499, 2249.1]);
    });

    it("a matching item that the member price beats is still 'applies' (no error)", () => {
      const weak = promo({ id: "t1", kind: "code", pct: 1, code: "TEES1", styleCodes: ["pace-tee"] });
      const r = price([{ skuId: "tee-s", qty: 1 }], { customer: memberOf(), code: "TEES1" }, { promotions: [weak] });
      expect(r.lines[0]).toEqual({ skuId: "tee-s", qty: 1, unitPrice: 2299 });
      expect(r.codeError).toBeUndefined();
    });

    it("an expired scoped code says 'not valid today', not 'doesn't apply'", () => {
      const r = price([{ skuId: "hoodie", qty: 1 }], { code: "TEES10" }, { promotions: [TEES10], today: "2027-02-01" });
      expect(r.codeError).toBe("The code TEES10 is not valid today, so no discount was applied");
    });

    it("planSale still goes through at the normal price", () => {
      const r = plan({ lines: [{ skuId: "hoodie", qty: 1 }], tenders: [{ method: "card", amount: 4499 }], code: "TEES10" }, { promotions: [TEES10] });
      if (!r.ok) throw new Error(r.error);
      expect(r.sale.lines[0]).toEqual({ skuId: "hoodie", qty: 1, unitPrice: 4499 });
    });

    it("an empty basket with a live scoped code: no crash", () => {
      expect(priceSaleLines([], { at: AT, code: "TEES10" }, ctx({ promotions: [TEES10] })).ok).toBe(true);
    });
  });

  it("ENZI10 + 2 tees (no free piece): ENZI10 applies to the tees", () => {
    const r = price([{ skuId: "tee-s", qty: 2 }], { code: "ENZI10" });
    expect(r.lines[0]).toMatchObject({ unitPrice: 2249.1, promotionId: "promo-enzi10" });
  });
});

describe("birthday month at the day boundary (IST)", () => {
  const tz = process.env.TZ;
  beforeAll(() => void (process.env.TZ = "Asia/Kolkata"));
  afterAll(() => void (tz === undefined ? delete process.env.TZ : (process.env.TZ = tz)));
  const bday = promo({ id: "promo-birthday", kind: "member", pct: 30, birthday: true, endsOn: "2027-12-31" });
  const sale = (at: string) => planSale(
    { id: "s", number: "BND/0002", at, by: "A", lines: [{ skuId: "tee-s", qty: 1 }], tenders: [{ method: "cash", amount: 3000 }], customer: memberOf("01-15") },
    ctx({ promotions: [bday], today: undefined }),
  );

  it("00:30 IST on 1 January (still 31 Dec in UTC) is the January birthday month", () => {
    const r = sale("2026-12-31T19:00:00.000Z");
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines[0]).toMatchObject({ unitPrice: 1749.3, promotionId: "promo-birthday" });
  });

  it("23:59 IST on 31 December is not: member price", () => {
    const r = sale("2026-12-31T18:29:00.000Z");
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.lines[0]).toEqual({ skuId: "tee-s", qty: 1, unitPrice: 2299 });
  });

  it("a guest never gets a birthday offer, and a member without a birthday neither", () => {
    expect(priceSaleLines([{ skuId: "tee-s", qty: 1 }], { at: AT, customer: guest }, ctx({ promotions: [bday], today: "2027-01-01" }))).toMatchObject({ lines: [{ unitPrice: 2499 }] });
    expect(priceSaleLines([{ skuId: "tee-s", qty: 1 }], { at: AT, customer: memberOf() }, ctx({ promotions: [bday], today: "2027-01-01" }))).toMatchObject({ lines: [{ unitPrice: 2299 }] });
  });
});

describe("early access", () => {
  const launching = (launchOn: string) => ({ styleOf: (id: string) => (id === "tee-s" ? { ...TEE, launchOn } : STYLE[id]) });
  const msg = "tee-s launches on 2026-12-13; until then only members can buy it";

  it("a guest is refused inside the window with the exact sentence; nothing is planned", () => {
    expect(plan({ customer: guest }, launching("2026-12-13"))).toEqual({ ok: false, error: msg });
    expect(plan({}, launching("2026-12-13"))).toEqual({ ok: false, error: msg }); // no customer at all
  });

  it("one early-access item refuses the whole basket, even with a valid code", () => {
    expect(plan({ lines: [{ skuId: "hoodie", qty: 1 }, { skuId: "tee-s", qty: 1 }], code: "ENZI10" }, launching("2026-12-13"))).toEqual({ ok: false, error: msg });
  });

  it("a member may buy from two days before launch, not three", () => {
    expect(plan({ customer: memberOf() }, launching("2026-12-13")).ok).toBe(true); // today = launch - 2
    expect(plan({ customer: memberOf() }, launching("2026-12-14"))).toEqual({ ok: false, error: "tee-s launches on 2026-12-14; until then only members can buy it" });
  });

  it("on launch day everyone may buy, and the day before a guest may not", () => {
    expect(plan({ customer: guest }, launching(TODAY)).ok).toBe(true);
    expect(plan({ customer: guest }, launching("2026-12-12")).ok).toBe(false);
    expect(plan({ customer: guest }, launching("2026-12-01")).ok).toBe(true);
  });

  it("launch day by the local IST day of `at` when today is not given", () => {
    const tz = process.env.TZ;
    process.env.TZ = "Asia/Kolkata";
    try {
      const c = { ...launching("2026-12-13"), today: undefined };
      expect(plan({ at: "2026-12-12T19:00:00.000Z", customer: guest }, c).ok).toBe(true); // 00:30 IST on the 13th
      expect(plan({ at: "2026-12-12T18:29:00.000Z", customer: guest }, c).ok).toBe(false); // 23:59 IST on the 12th
    } finally {
      if (tz === undefined) delete process.env.TZ;
      else process.env.TZ = tz;
    }
  });
});

describe("payment on a discounted total", () => {
  const three = [{ skuId: "tee-s", qty: 3 }]; // 4998
  it("card exactly the discounted total is approved, no change", () => {
    const r = plan({ lines: three, tenders: [{ method: "card", amount: 4998 }] });
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.changeGiven).toBe(0);
    expect(r.sale.tenders[0]!.ref).toBe("DEMO-APPROVED");
  });

  it("card at the old MRP total is refused (no change on card); a paisa short is refused", () => {
    expect(plan({ lines: three, tenders: [{ method: "card", amount: 7497 }] })).toMatchObject({ ok: false, error: expect.stringContaining("change") });
    expect(plan({ lines: three, tenders: [{ method: "card", amount: 4997.99 }] }).ok).toBe(false);
  });

  it("cash over the discounted total gives change to the paisa (ENZI10 on a hoodie)", () => {
    const r = plan({ lines: [{ skuId: "hoodie", qty: 1 }], tenders: [{ method: "cash", amount: 4100 }], code: "ENZI10" });
    if (!r.ok) throw new Error(r.error);
    expect(r.sale.changeGiven).toBe(50.9);
  });

  it("UPI + an offer: exact UPI is accepted with its demo ref; UPI over the total is refused", () => {
    const ok = plan({ lines: [{ skuId: "hoodie", qty: 1 }], tenders: [{ method: "upi", amount: 4049.1 }], code: "ENZI10" });
    if (!ok.ok) throw new Error(ok.error);
    expect(ok.sale.tenders[0]).toEqual({ method: "upi", amount: 4049.1, ref: "DEMO-UPI-BND/0001" });
    expect(plan({ lines: [{ skuId: "hoodie", qty: 1 }], tenders: [{ method: "upi", amount: 4499 }], code: "ENZI10" }).ok).toBe(false);
  });

  it("a member earns points on the discounted amount, not the MRP", () => {
    const r = plan({ lines: three, tenders: [{ method: "card", amount: 4998 }], customer: memberOf() });
    if (!r.ok) throw new Error(r.error);
    const asMrp = plan({ lines: [{ skuId: "tee-s", qty: 2 }], tenders: [{ method: "card", amount: 4598 }], customer: memberOf() }); // 2 x 2299
    if (!asMrp.ok) throw new Error(asMrp.error);
    expect(r.pointsEntries[0]!.points).toBeLessThanOrEqual(Math.floor(4998 / 100) * 2);
    expect(r.pointsEntries[0]!.points).toBeGreaterThan(asMrp.pointsEntries[0]!.points);
  });
});

describe("errors", () => {
  it("an unknown SKU is still refused by name, before any offer", () => {
    expect(priceSaleLines([{ skuId: "nope", qty: 1 }], { at: AT, code: "ENZI10" }, ctx())).toEqual({ ok: false, error: "Unknown item nope" });
  });

  it("an empty basket prices to nothing", () => {
    expect(priceSaleLines([], { at: AT }, ctx())).toEqual({ ok: true, lines: [], discount: 0 });
  });
});
