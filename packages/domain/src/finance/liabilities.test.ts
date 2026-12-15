import type { TrialRow } from "./journal";
import { pointExpiryBuckets, pointsCheck, storeCreditCheck } from "./liabilities";

const row = (code: string, closing: number): TrialRow => ({ code, name: code, opening: 0, debit: 0, credit: 0, closing });

describe("storeCreditCheck", () => {
  it("compares 2400 with the customers' balances in paise", () => {
    const c = storeCreditCheck([row("2400", 15000)], [
      { at: "2026-01-01", customerId: "a", kind: "issue", amount: 100, ref: "r1" },
      { at: "2026-01-02", customerId: "b", kind: "issue", amount: 80.5, ref: "r2" },
      { at: "2026-01-03", customerId: "b", kind: "spend", amount: 30.5, ref: "o1" },
    ]);
    expect(c).toEqual({ gl: 15000, subledger: 15000, difference: 0 });
  });
  it("shows the difference, and zero for no data", () => {
    expect(storeCreditCheck([row("2400", 500)], [])).toEqual({ gl: 500, subledger: 0, difference: 500 });
    expect(storeCreditCheck([], []).difference).toBe(0);
  });
});

describe("points", () => {
  const e = [
    { at: "2026-06-01", customerId: "a", kind: "earn" as const, points: 50, ref: "o1" },
    { at: "2026-12-01", customerId: "b", kind: "earn" as const, points: 20, ref: "o2" },
  ];
  it("check uses live points times point value", () => {
    expect(pointsCheck([row("2410", 7000)], e, "2026-12-15")).toEqual({ gl: 7000, subledger: 7000, difference: 0 });
  });
  it("buckets by expiry date", () => {
    // a's 50 lapse 2027-06-01 (later); b's 20 lapse 2027-12-01 (later)
    expect(pointExpiryBuckets(e, "2026-12-15")).toEqual({ within30: 0, within60: 0, within90: 0, later: 70 });
    expect(pointExpiryBuckets(e, "2027-05-10")).toEqual({ within30: 50, within60: 0, within90: 0, later: 20 });
    expect(pointExpiryBuckets(e, "2027-04-10")).toEqual({ within30: 0, within60: 50, within90: 0, later: 20 });
    expect(pointExpiryBuckets(e, "2027-03-10")).toEqual({ within30: 0, within60: 0, within90: 50, later: 20 });
  });
});
