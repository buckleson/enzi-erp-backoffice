import { describe, expect, it } from "vitest";
import { EARLY_ACCESS_DAYS, STYLE_SIZES, StyleSchema, onSaleFor, type Style } from "./style";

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
const M = { member: true };
const G = { member: false };

describe("EARLY_ACCESS_DAYS / onSaleFor", () => {
  it("early access is 2 days", () => {
    expect(EARLY_ACCESS_DAYS).toBe(2);
  });

  it("no launchOn: on sale to everyone, any day", () => {
    for (const t of ["1970-01-01", "2026-12-12", "2099-12-31"]) {
      expect(onSaleFor({}, M, t)).toBe(true);
      expect(onSaleFor({}, G, t)).toBe(true);
      expect(onSaleFor({ launchOn: undefined }, G, t)).toBe(true);
    }
  });

  it.each([
    ["2026-12-12", false, false],
    ["2026-12-13", true, false], // exactly 2 days before: members only
    ["2026-12-14", true, false], // non-member one day before: no
    ["2026-12-15", true, true], // launch day: everyone
    ["2026-12-16", true, true],
  ])("launch 2026-12-15, today %s -> member %s, non-member %s", (t, mem, other) => {
    const s = { launchOn: "2026-12-15" };
    expect(onSaleFor(s, M, t)).toBe(mem);
    expect(onSaleFor(s, G, t)).toBe(other);
  });

  it.each([
    ["2027-01-01", "2026-12-30", "2026-12-29"], // across a year end
    ["2026-12-02", "2026-11-30", "2026-11-29"], // across a month end
    ["2027-03-01", "2027-02-27", "2027-02-26"], // non-leap March
    ["2028-03-01", "2028-02-28", "2028-02-27"], // leap March
    ["2028-03-02", "2028-02-29", "2028-02-28"],
  ])("launch %s: members from %s, not %s", (launchOn, from, dayBefore) => {
    expect(onSaleFor({ launchOn }, M, from)).toBe(true);
    expect(onSaleFor({ launchOn }, M, dayBefore)).toBe(false);
    expect(onSaleFor({ launchOn }, G, from)).toBe(false);
    expect(onSaleFor({ launchOn }, G, launchOn)).toBe(true);
  });

  it("does not mutate a frozen style", () => {
    const s = Object.freeze({ launchOn: "2026-12-15" });
    expect(onSaleFor(s, Object.freeze({ member: true }), "2026-12-13")).toBe(true);
    expect(s.launchOn).toBe("2026-12-15");
  });
});

describe("StyleSchema.launchOn", () => {
  it("is optional and accepts YYYY-MM-DD", () => {
    expect(StyleSchema.safeParse(style()).success).toBe(true);
    expect(StyleSchema.safeParse(style({ launchOn: "2027-01-01" })).success).toBe(true);
  });

  it.each(["2027-1-01", "27-01-01", "2027/01/01", "", "2027-01-01T00:00:00Z"])("rejects %j", (launchOn) => {
    expect(StyleSchema.safeParse(style({ launchOn })).success).toBe(false);
  });
});
