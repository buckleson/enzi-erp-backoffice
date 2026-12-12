import { describe, expect, it } from "vitest";
import { MemberSchema } from "./customer";
import { PromotionSchema, applyPromotions, type Promotion } from "./promotion";
import { EARLY_ACCESS_DAYS, StyleSchema, onSaleFor } from "../product/style";

const base = { styleCodes: [], startsOn: "2026-12-01", endsOn: "2026-12-31" };
const promo = (
  o: Partial<Promotion> & Pick<Promotion, "id" | "kind" | "pct">,
): Promotion => ({ name: o.id, ...base, ...o });
const line = (
  skuId: string,
  listPrice: number,
  qty = 1,
  styleCode = "tee",
) => ({ skuId, styleCode, qty, listPrice });
const today = "2026-12-12";

describe("PromotionSchema", () => {
  const ok = promo({ id: "a", kind: "price-drop", pct: 10 });
  it("accepts a valid drop and rejects bad kinds of input", () => {
    expect(PromotionSchema.safeParse(ok).success).toBe(true);
    expect(PromotionSchema.safeParse({ ...ok, kind: "code" }).success).toBe(
      false,
    );
    expect(
      PromotionSchema.safeParse({ ...ok, kind: "buy-x-get-y", buyQty: 1 })
        .success,
    ).toBe(false);
    expect(
      PromotionSchema.safeParse({
        ...ok,
        kind: "buy-x-get-y",
        buyQty: 1,
        getQty: 1,
      }).success,
    ).toBe(true);
    expect(PromotionSchema.safeParse({ ...ok, pct: 0 }).success).toBe(false);
    expect(PromotionSchema.safeParse({ ...ok, pct: 101 }).success).toBe(false);
    expect(
      PromotionSchema.safeParse({ ...ok, endsOn: "2026-11-30" }).success,
    ).toBe(false);
  });
});

describe("real calendar dates", () => {
  const ok = promo({ id: "a", kind: "price-drop", pct: 10 });
  it("refuses 2026-02-29, 2026-04-31 and 2026-13-45; accepts 2028-02-29", () => {
    for (const d of ["2026-02-29", "2026-04-31", "2026-13-45"]) {
      expect(PromotionSchema.safeParse({ ...ok, startsOn: d, endsOn: "2030-01-01" }).success).toBe(false);
      expect(PromotionSchema.safeParse({ ...ok, startsOn: "2026-01-01", endsOn: d }).success).toBe(false);
    }
    expect(PromotionSchema.safeParse({ ...ok, startsOn: "2028-02-29", endsOn: "2028-03-01" }).success).toBe(true);
  });
  it("applies to a style launch date", () => {
    const style = { id: "s", createdAt: "", updatedAt: "", code: "t", name: "T", category: "tops", gender: "men", season: "x", colours: [{ code: "a", name: "A", swatch: "a" }], sizes: ["M"], mrp: 10, cost: 5, hsn: "6109", status: "active" };
    expect(StyleSchema.safeParse({ ...style, launchOn: "2026-02-29" }).success).toBe(false);
    expect(StyleSchema.safeParse({ ...style, launchOn: "2028-02-29" }).success).toBe(true);
  });
});

describe("applyPromotions", () => {
  it("applies a live price drop on MRP and ignores expired ones", () => {
    const r = applyPromotions(
      [line("a", 999)],
      [promo({ id: "d", kind: "price-drop", pct: 10 })],
      { today },
    );
    expect(r.lines[0]).toMatchObject({ unitPrice: 899.1, promotionId: "d" });
    expect(r.discount).toBe(99.9);
    const none = applyPromotions(
      [line("a", 999)],
      [promo({ id: "d", kind: "price-drop", pct: 10 })],
      { today: "2027-01-01" },
    );
    expect(none.discount).toBe(0);
    expect(none.lines[0]!.promotionId).toBeUndefined();
  });
  it("matches codes case-insensitively and trimmed; members only; birthday month", () => {
    const code = promo({ id: "c", kind: "code", pct: 20, code: "Winter" });
    expect(
      applyPromotions([line("a", 100)], [code], { today, code: "  WINTER " })
        .discount,
    ).toBe(20);
    expect(
      applyPromotions([line("a", 100)], [code], { today, code: "x" }).discount,
    ).toBe(0);
    expect(applyPromotions([line("a", 100)], [code], { today }).discount).toBe(
      0,
    );
    const m = promo({ id: "m", kind: "member", pct: 5 });
    expect(applyPromotions([line("a", 100)], [m], { today }).discount).toBe(0);
    expect(
      applyPromotions([line("a", 100)], [m], { today, member: true }).discount,
    ).toBe(5);
    const b = promo({ id: "b", kind: "member", pct: 15, birthday: true });
    expect(
      applyPromotions([line("a", 100)], [b], {
        today,
        member: true,
        birthday: "12-30",
      }).discount,
    ).toBe(15);
    expect(
      applyPromotions([line("a", 100)], [b], {
        today,
        member: true,
        birthday: "11-30",
      }).discount,
    ).toBe(0);
    expect(
      applyPromotions([line("a", 100)], [b], { today, member: true }).discount,
    ).toBe(0);
    expect(
      applyPromotions([line("a", 100)], [b], { today, birthday: "12-01" })
        .discount,
    ).toBe(0);
  });
  it("gives each line its best single promotion and respects styleCodes", () => {
    const ps = [
      promo({ id: "ten", kind: "price-drop", pct: 10 }),
      promo({ id: "tw", kind: "price-drop", pct: 25, styleCodes: ["hood"] }),
    ];
    const r = applyPromotions([line("a", 200), line("b", 200, 1, "hood")], ps, {
      today,
    });
    expect(r.lines.map((l) => [l.unitPrice, l.promotionId])).toEqual([
      [180, "ten"],
      [150, "tw"],
    ]);
    expect(r.discount).toBe(70);
  });
  it("buy 1 get 1 frees the cheapest piece and totals add up exactly", () => {
    const bx = promo({
      id: "bx",
      kind: "buy-x-get-y",
      pct: 100,
      buyQty: 1,
      getQty: 1,
    });
    const r = applyPromotions([line("a", 999), line("b", 499)], [bx], {
      today,
    });
    expect(r.discount).toBe(499);
    const paid = r.lines.reduce(
      (n, l) => n + Math.round(l.unitPrice * l.qty * 100),
      0,
    );
    expect(paid).toBe(99900);
    const three = applyPromotions([line("a", 100, 3)], [bx], { today });
    expect(three.lines[0]!.unitPrice).toBe(66.67);
    expect(three.discount).toBe(99.99);
    expect(applyPromotions([line("a", 100, 1)], [bx], { today }).discount).toBe(
      0,
    );
  });
  it("keeps whole paise and does not mutate inputs", () => {
    const lines = [line("a", 333.33, 3)];
    const ps = [promo({ id: "d", kind: "price-drop", pct: 33 })];
    const before = JSON.stringify([lines, ps]);
    const r = applyPromotions(lines, ps, { today });
    expect(Number.isInteger(Math.round(r.discount * 100))).toBe(true);
    expect(r.discount).toBe(Math.round(r.discount * 100) / 100);
    expect(JSON.stringify([lines, ps])).toBe(before);
  });
});

describe("member birthday", () => {
  const m = {
    joinedAt: "x",
    via: "store",
    otpVerifiedAt: "x",
    tier: "member",
    consent: { whatsapp: true, email: true },
    preferredChannel: "email",
  };
  it("validates MM-DD", () => {
    expect(MemberSchema.safeParse({ ...m, birthday: "02-29" }).success).toBe(
      true,
    );
    expect(MemberSchema.safeParse({ ...m, birthday: "02-30" }).success).toBe(
      false,
    );
    expect(MemberSchema.safeParse({ ...m, birthday: "13-01" }).success).toBe(
      false,
    );
    expect(MemberSchema.safeParse({ ...m, birthday: "00-10" }).success).toBe(
      false,
    );
    expect(MemberSchema.safeParse(m).success).toBe(true);
  });
});

describe("onSaleFor", () => {
  it("lets members in two days early", () => {
    expect(EARLY_ACCESS_DAYS).toBe(2);
    const s = { launchOn: "2026-03-01" };
    expect(onSaleFor(s, { member: true }, "2026-02-27")).toBe(true);
    expect(onSaleFor(s, { member: true }, "2026-02-26")).toBe(false);
    expect(onSaleFor(s, { member: false }, "2026-02-28")).toBe(false);
    expect(onSaleFor(s, { member: false }, "2026-03-01")).toBe(true);
    expect(onSaleFor({}, { member: false }, "2000-01-01")).toBe(true);
  });
});
