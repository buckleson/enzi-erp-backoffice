import { describe, expect, it } from "vitest";
import { localToday } from "../dates";
import { PromotionSchema, applyPromotions, type PromoLine, type Promotion } from "./promotion";

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === "object") {
    Object.values(o as object).forEach(deepFreeze);
    Object.freeze(o);
  }
  return o;
};

const base = { styleCodes: [] as string[], startsOn: "2026-12-01", endsOn: "2026-12-31" };
const promo = (o: Partial<Promotion> & Pick<Promotion, "id" | "kind" | "pct">): Promotion => ({
  name: o.id,
  ...base,
  ...o,
});
const line = (skuId: string, listPrice: number, qty = 1, styleCode = "tee"): PromoLine => ({
  skuId,
  styleCode,
  qty,
  listPrice,
});
const today = "2026-12-12";
const b2g1 = (o: Partial<Promotion> = {}) => promo({ id: "b2g1", kind: "buy-x-get-y", pct: 100, buyQty: 2, getQty: 1, ...o });

const paiseOf = (r: number) => Math.round(r * 100);
const isWholePaise = (r: number) => Math.abs(r * 100 - Math.round(r * 100)) < 1e-6;
/** list total − Σ unitPrice×qty, in paise. */
const gapPaise = (lines: readonly PromoLine[], out: ReturnType<typeof applyPromotions>) =>
  lines.reduce((n, l, i) => n + (paiseOf(l.listPrice) - paiseOf(out.lines[i]!.unitPrice)) * l.qty, 0);

// ---------------------------------------------------------------- schema
describe("PromotionSchema boundaries", () => {
  const drop = promo({ id: "d", kind: "price-drop", pct: 10 });
  const ok = (p: unknown) => PromotionSchema.safeParse(p).success;

  it.each([
    [1, true],
    [100, true],
    [0.99, false],
    [100.01, false],
    [0, false],
    [-5, false],
  ])("pct %s -> %s", (pct, want) => {
    expect(ok({ ...drop, pct })).toBe(want);
  });

  it("code kind: missing, empty and whitespace-only codes are rejected; one char after trim is accepted", () => {
    const c = promo({ id: "c", kind: "code", pct: 10 });
    expect(ok(c)).toBe(false);
    expect(ok({ ...c, code: "" })).toBe(false);
    expect(ok({ ...c, code: "   " })).toBe(false);
    expect(ok({ ...c, code: "\t\n" })).toBe(false);
    expect(ok({ ...c, code: "A" })).toBe(true);
    expect(ok({ ...c, code: "  A  " })).toBe(true);
  });

  it("code kind failure is reported on the code path", () => {
    const r = PromotionSchema.safeParse(promo({ id: "c", kind: "code", pct: 10, code: " " }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("code");
  });

  it.each([
    [{ buyQty: 1, getQty: 1 }, true],
    [{ buyQty: 0, getQty: 1 }, false],
    [{ buyQty: 1, getQty: 0 }, false],
    [{ buyQty: 1 }, false],
    [{ getQty: 1 }, false],
    [{}, false],
    [{ buyQty: 1.5, getQty: 1 }, false],
    [{ buyQty: 1, getQty: 2.5 }, false],
    [{ buyQty: -1, getQty: 1 }, false],
    [{ buyQty: 5, getQty: 3 }, true],
  ])("buy-x-get-y %j -> %s", (q, want) => {
    expect(ok({ ...promo({ id: "b", kind: "buy-x-get-y", pct: 100 }), ...q })).toBe(want);
  });

  it("endsOn equal to startsOn is accepted (single day); one day before is rejected, also across month and year", () => {
    expect(ok({ ...drop, startsOn: "2026-12-12", endsOn: "2026-12-12" })).toBe(true);
    expect(ok({ ...drop, startsOn: "2026-12-12", endsOn: "2026-12-11" })).toBe(false);
    expect(ok({ ...drop, startsOn: "2026-12-01", endsOn: "2026-11-30" })).toBe(false);
    expect(ok({ ...drop, startsOn: "2027-01-01", endsOn: "2026-12-31" })).toBe(false);
    expect(ok({ ...drop, startsOn: "2026-12-31", endsOn: "2027-01-01" })).toBe(true);
    const r = PromotionSchema.safeParse({ ...drop, startsOn: "2026-12-12", endsOn: "2026-12-11" });
    if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("endsOn");
  });

  it.each(["2026-12-1", "26-12-01", "2026/12/01", "", "2026-12-01T00:00"])("rejects malformed date %j", (d) => {
    expect(ok({ ...drop, startsOn: d })).toBe(false);
    expect(ok({ ...drop, endsOn: d })).toBe(false);
  });

  it.each(["code", "buy-x-get-y", "price-drop"] as const)("birthday: true is rejected on %s", (kind) => {
    const p = { ...promo({ id: "x", kind, pct: 10, code: "X", buyQty: 1, getQty: 1 }), birthday: true };
    const r = PromotionSchema.safeParse(p);
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("birthday");
  });

  it("birthday: true on member, and birthday: false on any kind, are accepted", () => {
    expect(ok(promo({ id: "m", kind: "member", pct: 10, birthday: true }))).toBe(true);
    expect(ok({ ...drop, birthday: false })).toBe(true);
  });

  it("rejects unknown kind, empty id/name, missing styleCodes", () => {
    expect(ok({ ...drop, kind: "bogo" })).toBe(false);
    expect(ok({ ...drop, id: "" })).toBe(false);
    expect(ok({ ...drop, name: "" })).toBe(false);
    const { styleCodes: _s, ...noStyles } = drop;
    expect(ok(noStyles)).toBe(false);
  });
});

// ---------------------------------------------------------------- dates
describe("applyPromotions: live window (dates inclusive)", () => {
  const p = (startsOn: string, endsOn: string) => [promo({ id: "d", kind: "price-drop", pct: 10, startsOn, endsOn })];
  const applied = (promos: Promotion[], t: string) =>
    applyPromotions([line("a", 100)], promos, { today: t }).lines[0]!.promotionId === "d";

  it.each([
    ["2026-12-04", false],
    ["2026-12-05", true],
    ["2026-12-07", true],
    ["2026-12-08", false],
  ])("window 12-05..12-07, today %s -> %s", (t, want) => {
    expect(applied(p("2026-12-05", "2026-12-07"), t)).toBe(want);
  });

  it.each([
    ["2026-12-11", false],
    ["2026-12-12", true],
    ["2026-12-13", false],
  ])("single-day promotion on 12-12, today %s -> %s", (t, want) => {
    expect(applied(p("2026-12-12", "2026-12-12"), t)).toBe(want);
  });

  it.each([
    ["2026-11-29", false],
    ["2026-11-30", true],
    ["2026-12-01", true],
    ["2026-12-02", false],
  ])("across a month end (11-30..12-01), today %s -> %s", (t, want) => {
    expect(applied(p("2026-11-30", "2026-12-01"), t)).toBe(want);
  });

  it.each([
    ["2026-12-30", false],
    ["2026-12-31", true],
    ["2027-01-01", true],
    ["2027-01-02", false],
  ])("across a year end (12-31..01-01), today %s -> %s", (t, want) => {
    expect(applied(p("2026-12-31", "2027-01-01"), t)).toBe(want);
  });

  it("today taken from a 00:30 local time is that local day (start day applies, previous end day does not)", () => {
    const t = localToday(new Date(2026, 11, 1, 0, 30));
    expect(t).toBe("2026-12-01");
    expect(applied(p("2026-12-01", "2026-12-31"), t)).toBe(true);
    expect(applied(p("2026-11-01", "2026-11-30"), t)).toBe(false);
  });
});

// ---------------------------------------------------------------- codes
describe("applyPromotions: codes", () => {
  const c = promo({ id: "c", kind: "code", pct: 10, code: "Save10" });
  const run = (code: string | undefined, promos: Promotion[] = [c], t = today) =>
    applyPromotions([line("a", 100)], promos, { today: t, code }).lines[0]!;

  it.each(["save10", "SAVE10", "Save10", "  save10  ", "\tSAVE10\n"])("matches %j case-insensitively and trimmed", (code) => {
    expect(run(code).promotionId).toBe("c");
    expect(run(code).unitPrice).toBe(90);
  });

  it("a promotion code with surrounding spaces still matches", () => {
    expect(run("save10", [{ ...c, code: "  SAVE10 " }]).promotionId).toBe("c");
  });

  it.each([undefined, "", "   ", "save1", "save100", "save 10", "SAVE-10"])("does not match %j", (code) => {
    const r = run(code);
    expect(r.promotionId).toBeUndefined();
    expect(r.unitPrice).toBe(100);
  });

  it("a code given with no code promotion changes nothing and does not throw; other kinds still apply", () => {
    const drop = promo({ id: "d", kind: "price-drop", pct: 5 });
    expect(run("save10", []).unitPrice).toBe(100);
    expect(run("save10", [drop]).promotionId).toBe("d");
  });

  it("an expired (or not yet started) code does not apply", () => {
    const expired = { ...c, startsOn: "2026-11-01", endsOn: "2026-12-11" };
    const future = { ...c, startsOn: "2026-12-13", endsOn: "2026-12-31" };
    expect(run("save10", [expired]).promotionId).toBeUndefined();
    expect(run("save10", [future]).promotionId).toBeUndefined();
    expect(run("save10", [expired], "2026-12-11").promotionId).toBe("c");
  });

  it("only the code promotion whose code matches applies", () => {
    const other = promo({ id: "c2", kind: "code", pct: 50, code: "HALF" });
    expect(run("save10", [c, other]).promotionId).toBe("c");
  });
});

// ---------------------------------------------------------------- member / birthday
describe("applyPromotions: member and birthday", () => {
  const mem = promo({ id: "m", kind: "member", pct: 10 });
  const bday = promo({ id: "bd", kind: "member", pct: 20, birthday: true, startsOn: "2026-01-01", endsOn: "2028-12-31" });
  const run = (promos: Promotion[], ctx: { today?: string; member?: boolean; birthday?: string }) =>
    applyPromotions([line("a", 100)], promos, { today, ...ctx }).lines[0]!;

  it("member offers apply only to members", () => {
    expect(run([mem], { member: true }).promotionId).toBe("m");
    expect(run([mem], { member: false }).promotionId).toBeUndefined();
    expect(run([mem], {}).promotionId).toBeUndefined();
  });

  it("a non-member with a birthday in this month gets no birthday offer", () => {
    expect(run([bday], { member: false, birthday: "12-05" }).promotionId).toBeUndefined();
    expect(run([bday], { birthday: "12-05" }).promotionId).toBeUndefined();
  });

  it("a member without a birthday gets no birthday offer but still gets a plain member offer", () => {
    expect(run([bday], { member: true }).promotionId).toBeUndefined();
    expect(run([bday, mem], { member: true }).promotionId).toBe("m");
  });

  it("birthday month matches today's month (first and last day of month), not the neighbours", () => {
    expect(run([bday], { member: true, birthday: "12-01" }).promotionId).toBe("bd");
    expect(run([bday], { member: true, birthday: "12-31" }).promotionId).toBe("bd");
    expect(run([bday], { member: true, birthday: "11-30" }).promotionId).toBeUndefined();
    expect(run([bday], { member: true, birthday: "01-01" }).promotionId).toBeUndefined();
  });

  it("02-29 birthday gets the offer in February of a non-leap year, and not in March", () => {
    expect(run([bday], { member: true, birthday: "02-29", today: "2027-02-01" }).promotionId).toBe("bd");
    expect(run([bday], { member: true, birthday: "02-29", today: "2027-02-28" }).promotionId).toBe("bd");
    expect(run([bday], { member: true, birthday: "02-29", today: "2027-03-01" }).promotionId).toBeUndefined();
  });

  it("the birthday offer still respects its live window", () => {
    const short = { ...bday, startsOn: "2026-12-20", endsOn: "2026-12-31" };
    expect(run([short], { member: true, birthday: "12-25" }).promotionId).toBeUndefined();
  });
});

// ---------------------------------------------------------------- overlaps
describe("applyPromotions: one promotion per line (lowest wins, tie -> first)", () => {
  const drop = (pct: number) => promo({ id: "drop", kind: "price-drop", pct });
  const mem = (pct: number) => promo({ id: "mem", kind: "member", pct });
  const run = (promos: Promotion[]) => applyPromotions([line("a", 100)], promos, { today, member: true }).lines[0]!;

  it("price drop vs member offer: the lower unit price wins either way round", () => {
    expect(run([drop(10), mem(20)])).toMatchObject({ promotionId: "mem", unitPrice: 80 });
    expect(run([mem(20), drop(10)])).toMatchObject({ promotionId: "mem", unitPrice: 80 });
    expect(run([drop(30), mem(20)])).toMatchObject({ promotionId: "drop", unitPrice: 70 });
  });

  it("a tie goes to the first in the list", () => {
    expect(run([drop(20), mem(20)]).promotionId).toBe("drop");
    expect(run([mem(20), drop(20)]).promotionId).toBe("mem");
  });

  it("a tie after rounding goes to the first in the list", () => {
    // 0.99 at 33% -> 66.33 paise -> 66; at 33.4% -> 65.93 -> 66
    const a = promo({ id: "a", kind: "price-drop", pct: 33 });
    const b = promo({ id: "b", kind: "price-drop", pct: 33.4 });
    const r = applyPromotions([line("x", 0.99)], [a, b], { today }).lines[0]!;
    expect(r).toMatchObject({ unitPrice: 0.66, promotionId: "a" });
  });

  it("price drops never stack: two 50% drops give 50%, not 75%", () => {
    const a = promo({ id: "a", kind: "price-drop", pct: 50 });
    const b = promo({ id: "b", kind: "price-drop", pct: 50 });
    expect(applyPromotions([line("x", 100)], [a, b], { today }).lines[0]!.unitPrice).toBe(50);
  });

  it("styleCodes filter: a drop for another style does not touch the line", () => {
    const p = promo({ id: "d", kind: "price-drop", pct: 50, styleCodes: ["jeans"] });
    const r = applyPromotions([line("a", 100, 1, "tee"), line("b", 100, 1, "jeans")], [p], { today });
    expect(r.lines[0]!.promotionId).toBeUndefined();
    expect(r.lines[1]!.promotionId).toBe("d");
    expect(r.discount).toBe(50);
  });
});

// ---------------------------------------------------------------- buy X get Y
describe("applyPromotions: buy X get Y", () => {
  it("exactly buy+get pieces on one line: 3 x 100, buy 2 get 1 -> unit 66.67, discount 99.99", () => {
    const r = applyPromotions([line("a", 100, 3)], [b2g1()], { today });
    expect(r.lines[0]).toMatchObject({ unitPrice: 66.67, promotionId: "b2g1" });
    expect(r.discount).toBe(99.99);
  });

  it("fewer than buy+get pieces: nothing is freed and no promotionId", () => {
    const r = applyPromotions([line("a", 100, 2)], [b2g1()], { today });
    expect(r.lines[0]!.unitPrice).toBe(100);
    expect(r.lines[0]!.promotionId).toBeUndefined();
    expect(r.discount).toBe(0);
  });

  it("one more than a group (4 pieces) still frees only one", () => {
    const r = applyPromotions([line("a", 100, 4)], [b2g1()], { today });
    expect(r.lines[0]!.unitPrice).toBe(75);
    expect(r.discount).toBe(100);
  });

  it("two full groups (6 pieces) free two", () => {
    const r = applyPromotions([line("a", 100, 6)], [b2g1()], { today });
    expect(r.lines[0]!.unitPrice).toBe(66.67);
    expect(r.discount).toBe(199.98);
  });

  it("mixed prices across lines: the cheapest piece is freed and the discount is spread by price, last line takes rounding", () => {
    const lines = [line("a", 300), line("b", 200), line("c", 100)];
    const r = applyPromotions(lines, [b2g1()], { today });
    expect(r.lines.map((l) => l.unitPrice)).toEqual([250, 166.67, 83.33]);
    expect(r.lines.every((l) => l.promotionId === "b2g1")).toBe(true);
    expect(r.discount).toBe(100);
  });

  it("the cheapest piece is freed even when it sits on the first line", () => {
    const r = applyPromotions([line("c", 100), line("a", 300), line("b", 200)], [b2g1()], { today });
    expect(r.discount).toBe(100);
  });

  it("qty spread over several lines of the same style counts as one pool", () => {
    const lines = [line("tee-m", 100, 1), line("tee-l", 100, 2)];
    const r = applyPromotions(lines, [b2g1()], { today });
    expect(r.lines.map((l) => l.unitPrice)).toEqual([66.67, 66.67]);
    expect(r.discount).toBe(99.99);
  });

  it("styleCodes filter: other styles neither count towards the group nor get freed", () => {
    const p = b2g1({ styleCodes: ["tee"] });
    const short = applyPromotions([line("t", 100, 2, "tee"), line("j", 50, 1, "jeans")], [p], { today });
    expect(short.discount).toBe(0);
    const full = applyPromotions([line("t", 100, 3, "tee"), line("j", 50, 1, "jeans")], [p], { today });
    expect(full.lines[0]).toMatchObject({ unitPrice: 66.67, promotionId: "b2g1" });
    expect(full.lines[1]!.unitPrice).toBe(50);
    expect(full.lines[1]!.promotionId).toBeUndefined();
  });

  it("getQty > 1: buy 1 get 2 frees the two cheapest", () => {
    const p = promo({ id: "b1g2", kind: "buy-x-get-y", pct: 100, buyQty: 1, getQty: 2 });
    const r = applyPromotions([line("a", 300), line("b", 200), line("c", 100)], [p], { today });
    expect(r.lines.map((l) => l.unitPrice)).toEqual([150, 100, 50]);
    expect(r.discount).toBe(300);
  });

  it("pct 50: half off the freed piece (3 x 100 -> unit 83.33, discount 50.01, 1-paise gap)", () => {
    const r = applyPromotions([line("a", 100, 3)], [b2g1({ pct: 50 })], { today });
    expect(r.lines[0]!.unitPrice).toBe(83.33);
    expect(r.discount).toBe(50.01);
  });

  it("lines with qty 0 are ignored by the group", () => {
    const r = applyPromotions([line("z", 1, 0), line("a", 100, 3)], [b2g1()], { today });
    expect(r.lines[0]!.unitPrice).toBe(1);
    expect(r.lines[1]!.unitPrice).toBe(66.67);
    expect(r.discount).toBe(99.99);
  });

  it("each buy-x-get-y works over its own matching lines", () => {
    const tees = promo({ id: "tees", kind: "buy-x-get-y", pct: 100, buyQty: 2, getQty: 1, styleCodes: ["tee"] });
    const jeans = promo({ id: "jeans", kind: "buy-x-get-y", pct: 100, buyQty: 1, getQty: 1, styleCodes: ["jeans"] });
    const r = applyPromotions([line("t", 100, 3, "tee"), line("j", 200, 2, "jeans")], [tees, jeans], { today });
    expect(r.lines[0]).toMatchObject({ unitPrice: 66.67, promotionId: "tees" });
    expect(r.lines[1]).toMatchObject({ unitPrice: 100, promotionId: "jeans" });
  });

  it("a lower price drop wins a line from the group and the freed count is not recomputed", () => {
    const drop = promo({ id: "drop", kind: "price-drop", pct: 50, styleCodes: ["jeans"] });
    const lines = [line("a", 300), line("b", 200), line("c", 100, 1, "jeans")];
    const r = applyPromotions(lines, [b2g1(), drop], { today });
    expect(r.lines.map((l) => l.promotionId)).toEqual(["b2g1", "b2g1", "drop"]);
    expect(r.lines.map((l) => l.unitPrice)).toEqual([250, 166.67, 50]);
    expect(r.discount).toBe(133.33);
  });

  it("a price drop beating the whole group takes every line", () => {
    const drop = promo({ id: "drop", kind: "price-drop", pct: 40 });
    const r = applyPromotions([line("a", 100, 3)], [b2g1(), drop], { today });
    expect(r.lines[0]).toMatchObject({ unitPrice: 60, promotionId: "drop" });
  });

  it("buy-x-get-y tie with a later drop keeps the buy-x-get-y (first wins)", () => {
    // 4 x 100 buy 3 get 1 -> unit 75; drop 25% -> 75
    const p = promo({ id: "b3g1", kind: "buy-x-get-y", pct: 100, buyQty: 3, getQty: 1 });
    const drop = promo({ id: "drop", kind: "price-drop", pct: 25 });
    expect(applyPromotions([line("a", 100, 4)], [p, drop], { today }).lines[0]!.promotionId).toBe("b3g1");
    expect(applyPromotions([line("a", 100, 4)], [drop, p], { today }).lines[0]!.promotionId).toBe("drop");
  });

  it("records: per-unit rounding can make the gap larger than 1 paise (7 x 100, buy 6 get 1 -> discount 100.03)", () => {
    const p = promo({ id: "b6g1", kind: "buy-x-get-y", pct: 100, buyQty: 6, getQty: 1 });
    const lines = [line("a", 100, 7)];
    const r = applyPromotions(lines, [p], { today });
    expect(r.lines[0]!.unitPrice).toBe(85.71);
    // discount is still list total - sum(unit x qty) exactly
    expect(paiseOf(r.discount)).toBe(gapPaise(lines, r));
    expect(r.discount).toBe(100.03);
  });
});

// ---------------------------------------------------------------- money
describe("applyPromotions: money", () => {
  it("empty lines -> no lines, zero discount", () => {
    expect(applyPromotions([], [promo({ id: "d", kind: "price-drop", pct: 10 })], { today })).toEqual({ lines: [], discount: 0 });
  });

  it("empty promotions -> list prices, zero discount, no promotionId key", () => {
    const r = applyPromotions([line("a", 99.99, 2)], [], { today });
    expect(r.discount).toBe(0);
    expect(r.lines[0]).toEqual({ skuId: "a", qty: 2, listPrice: 99.99, unitPrice: 99.99 });
    expect("promotionId" in r.lines[0]!).toBe(false);
  });

  it("records: pct 100 price drop gives unit price 0 and the whole list total as discount", () => {
    const r = applyPromotions([line("a", 2499, 2)], [promo({ id: "d", kind: "price-drop", pct: 100 })], { today });
    expect(r.lines[0]).toMatchObject({ unitPrice: 0, promotionId: "d" });
    expect(r.discount).toBe(4998);
  });

  it("odd-paise drop rounds to whole paise (99.99 at 33% -> 66.99)", () => {
    const r = applyPromotions([line("a", 99.99, 3)], [promo({ id: "d", kind: "price-drop", pct: 33 })], { today });
    expect(r.lines[0]!.unitPrice).toBe(66.99);
    expect(r.discount).toBe(99);
  });

  it("float-noisy list prices (0.1 + 0.2) are treated as whole paise", () => {
    const r = applyPromotions([line("a", 0.1 + 0.2, 3)], [b2g1()], { today });
    expect(r.lines[0]!.unitPrice).toBe(0.2);
    expect(r.discount).toBe(0.3);
  });

  it("fuzz: every unit price and discount is whole paise, never negative, never above list, discount = list − Σ unit×qty", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
    const styles = ["tee", "jeans", "cap"];
    for (let n = 0; n < 300; n++) {
      const lines = Array.from({ length: 1 + Math.floor(rnd() * 5) }, (_, i) =>
        line(`s${i}`, Math.max(1, Math.floor(rnd() * 500000)) / 100, Math.floor(rnd() * 6), styles[Math.floor(rnd() * 3)]!),
      );
      const promos: Promotion[] = [
        promo({ id: "bx", kind: "buy-x-get-y", pct: 1 + Math.floor(rnd() * 100), buyQty: 1 + Math.floor(rnd() * 3), getQty: 1 + Math.floor(rnd() * 2) }),
        promo({ id: "bt", kind: "buy-x-get-y", pct: 100, buyQty: 1, getQty: 1, styleCodes: ["tee"] }),
        promo({ id: "d", kind: "price-drop", pct: 1 + Math.floor(rnd() * 100), styleCodes: [styles[Math.floor(rnd() * 3)]!] }),
        promo({ id: "m", kind: "member", pct: 1 + Math.floor(rnd() * 100) }),
      ];
      const r = applyPromotions(lines, promos, { today, member: rnd() < 0.5 });
      expect(isWholePaise(r.discount)).toBe(true);
      expect(paiseOf(r.discount)).toBe(gapPaise(lines, r));
      r.lines.forEach((l, i) => {
        expect(isWholePaise(l.unitPrice)).toBe(true);
        expect(l.unitPrice).toBeGreaterThanOrEqual(0);
        expect(l.unitPrice).toBeLessThanOrEqual(lines[i]!.listPrice);
        expect(l.qty).toBe(lines[i]!.qty);
      });
    }
  });
});

// ---------------------------------------------------------------- purity
describe("applyPromotions: purity", () => {
  it("frozen inputs are not mutated and output is deterministic", () => {
    const lines = deepFreeze([line("a", 300), line("b", 200, 2), line("c", 100, 1, "jeans")]);
    const promos = deepFreeze([
      b2g1(),
      promo({ id: "d", kind: "price-drop", pct: 50, styleCodes: ["jeans"] }),
      promo({ id: "m", kind: "member", pct: 5 }),
      promo({ id: "c", kind: "code", pct: 15, code: "X" }),
    ]);
    const ctx = deepFreeze({ today, member: true, birthday: "12-01", code: " x " });
    const snapshot = JSON.stringify({ lines, promos, ctx });
    const a = applyPromotions(lines, promos, ctx);
    const b = applyPromotions(lines, promos, ctx);
    expect(a).toEqual(b);
    expect(JSON.stringify({ lines, promos, ctx })).toBe(snapshot);
    expect(a.lines[0]).not.toBe(lines[0]);
  });
});
