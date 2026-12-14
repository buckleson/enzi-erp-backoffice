import { describe, expect, it } from "vitest";

import { bookPeriods, fiscalYearPeriods, periodOf } from "./calendar";

describe("fiscalYearPeriods", () => {
  it("makes 12 months from April", () => {
    const p = fiscalYearPeriods(4, 2026);
    expect(p).toHaveLength(12);
    expect(p[0]).toMatchObject({ no: 1, start: "2026-04-01", end: "2026-04-30" });
    expect(p[11]).toMatchObject({ no: 12, start: "2027-03-01", end: "2027-03-31" });
  });
  it("ends February on the 29th in a leap year", () => {
    expect(fiscalYearPeriods(4, 2027)[10].end).toBe("2028-02-29");
    expect(fiscalYearPeriods(4, 2026)[10].end).toBe("2027-02-28");
  });
  it("a January start stays in one calendar year", () => {
    expect(fiscalYearPeriods(1, 2026)[11].end).toBe("2026-12-31");
  });
  it("refuses a bad month or year", () => {
    expect(() => fiscalYearPeriods(13, 2026)).toThrow(RangeError);
    expect(() => fiscalYearPeriods(4, 1800)).toThrow(RangeError);
  });
  it("names periods <co>-<FY>-<nn>", () => {
    const p = bookPeriods("co-in", 4, 2026);
    expect(p[0].id).toBe("co-in-2026-01");
    expect(p[11].id).toBe("co-in-2026-12");
    expect(p.every((x) => x.status === "open")).toBe(true);
  });
});

describe("periodOf", () => {
  const p = bookPeriods("co-in", 4, 2026);
  it("finds first and last day", () => {
    expect(periodOf(p, "2026-04-01")?.no).toBe(1);
    expect(periodOf(p, "2027-03-31")?.no).toBe(12);
  });
  it("returns nothing outside the year or for a bad date", () => {
    expect(periodOf(p, "2026-03-31")).toBeUndefined();
    expect(periodOf(p, "2026-02-30")).toBeUndefined();
  });
});
