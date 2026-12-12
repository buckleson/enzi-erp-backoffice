import { describe, expect, it } from "vitest";
import { isRealDate } from "../dates";
import { STYLE_SIZES, StyleSchema, onSaleFor, type Style } from "../product/style";
import { PromotionSchema, applyPromotions, type Promotion } from "./promotion";

const LAST = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const mm = (m: number) => String(m).padStart(2, "0");

const drop = (o: Partial<Promotion> = {}): Promotion => ({
  id: "d",
  name: "d",
  kind: "price-drop",
  pct: 10,
  styleCodes: [],
  startsOn: "2026-12-01",
  endsOn: "2026-12-31",
  ...o,
});
const style = (over: Partial<Style> = {}): Style => ({
  id: "sty-x",
  createdAt: "2026-12-10T00:00:00.000Z",
  updatedAt: "2026-12-10T00:00:00.000Z",
  code: "pace-tee",
  name: "Pace Tee",
  category: "tops",
  gender: "unisex",
  season: "SS27",
  colours: [{ code: "ember", name: "Ember", swatch: "ember" }],
  sizes: [...STYLE_SIZES],
  mrp: 2499,
  cost: 820,
  hsn: "6109",
  status: "active",
  ...over,
});

describe("isRealDate", () => {
  it.each(LAST.map((d, i) => [mm(i + 1), d] as const))("month %s: last day %i ok, +1 refused (2027)", (m, d) => {
    expect(isRealDate(`2027-${m}-${d}`)).toBe(true);
    expect(isRealDate(`2027-${m}-${d + 1}`)).toBe(false);
  });

  it.each([
    ["2024-02-29", true],
    ["2028-02-29", true],
    ["2026-02-29", false],
    ["2027-02-29", false],
    ["2000-02-29", true], // divisible by 400
    ["1900-02-29", false], // century, not by 400
    ["2100-02-29", false],
    ["2400-02-29", true],
    ["2024-02-30", false],
    ["2100-02-28", true],
  ])("leap rule %s -> %s", (s, want) => {
    expect(isRealDate(s)).toBe(want);
  });

  it.each([
    "2026-00-10",
    "2026-13-01",
    "2026-13-45",
    "2026-01-00",
    "2026-12-32",
    "2026-99-99",
    " 2026-01-01",
    "2026-01-01 ",
    "2026-01-01\n",
    "\t2026-01-01",
    "2026-01-01T00:00:00.000Z",
    "2026-01-01T00:00",
    "2026-1-01",
    "2026-01-1",
    "26-01-01",
    "2026/01/01",
    "20260101",
    "+2026-01-01",
    "-2026-01-01",
    "２０２６-01-01", // full-width digits
    "",
  ])("refuses %j", (s) => {
    expect(isRealDate(s)).toBe(false);
  });

  it("accepts the first and last day of the year and of 9999", () => {
    expect(isRealDate("2026-01-01")).toBe(true);
    expect(isRealDate("2026-12-31")).toBe(true);
    expect(isRealDate("9999-12-31")).toBe(true);
  });

  it("records: years 0000-0099 are refused (Date.UTC maps 0-99 to 1900-1999)", () => {
    expect(isRealDate("0050-01-01")).toBe(false);
    expect(isRealDate("0100-01-01")).toBe(true);
  });
});

describe("PromotionSchema / StyleSchema use real dates", () => {
  const promoOk = (o: Partial<Promotion>) => PromotionSchema.safeParse(drop(o)).success;
  const styleOk = (launchOn: string) => StyleSchema.safeParse(style({ launchOn })).success;

  it.each(["2026-13-45", "2026-04-31", "2026-02-29", "2100-02-29", "2026-00-01", "2026-01-00", " 2026-01-01", "2026-01-01 ", "2026-01-01T00:00:00Z"])(
    "refuses %j as startsOn, endsOn and launchOn",
    (d) => {
      expect(promoOk({ startsOn: d, endsOn: "2200-01-01" })).toBe(false);
      expect(promoOk({ startsOn: "1990-01-01", endsOn: d })).toBe(false);
      expect(styleOk(d)).toBe(false);
    },
  );

  it("refusal is reported on the date's own path", () => {
    const r = PromotionSchema.safeParse(drop({ endsOn: "2026-12-32" }));
    expect(r.success).toBe(false);
    if (!r.success) expect(r.error.issues.map((i) => i.path.join("."))).toContain("endsOn");
  });

  it.each(["2000-02-29", "2028-02-29", "2027-01-31", "2027-04-30", "2027-12-31"])("accepts %s", (d) => {
    expect(promoOk({ startsOn: d, endsOn: d })).toBe(true);
    expect(styleOk(d)).toBe(true);
  });

  it("launchOn is still optional; endsOn >= startsOn still applies", () => {
    expect(StyleSchema.safeParse(style()).success).toBe(true);
    expect(promoOk({ startsOn: "2028-02-29", endsOn: "2028-02-28" })).toBe(false);
    expect(promoOk({ startsOn: "2028-02-28", endsOn: "2028-02-29" })).toBe(true);
  });
});

describe("applyPromotions / onSaleFor unchanged for valid dates", () => {
  it("live window over a leap day is inclusive at both ends", () => {
    const p = [drop({ startsOn: "2028-02-28", endsOn: "2028-02-29" })];
    const on = (today: string) => applyPromotions([{ skuId: "a", styleCode: "tee", qty: 1, listPrice: 100 }], p, { today }).lines[0]!;
    expect(on("2028-02-27").promotionId).toBeUndefined();
    expect(on("2028-02-28")).toMatchObject({ promotionId: "d", unitPrice: 90 });
    expect(on("2028-02-29").promotionId).toBe("d");
    expect(on("2028-03-01").promotionId).toBeUndefined();
  });

  it("early access across a leap day and a year end", () => {
    expect(onSaleFor({ launchOn: "2028-03-01" }, { member: true }, "2028-02-28")).toBe(true);
    expect(onSaleFor({ launchOn: "2028-03-01" }, { member: true }, "2028-02-27")).toBe(false);
    expect(onSaleFor({ launchOn: "2028-03-01" }, { member: false }, "2028-02-29")).toBe(false);
    expect(onSaleFor({ launchOn: "2027-01-01" }, { member: true }, "2026-12-30")).toBe(true);
    expect(onSaleFor({ launchOn: "2027-01-01" }, { member: false }, "2027-01-01")).toBe(true);
  });
});
