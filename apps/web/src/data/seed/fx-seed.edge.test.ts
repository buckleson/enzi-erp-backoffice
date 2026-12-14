import { latestRateToInr } from "@enzi/domain/procurement/purchase-order";
import { describe, expect, it } from "vitest";
import fx from "./fx.json";

// @enzi/domain has no "./finance/*" export yet, so this mirrors rateOn's AC4 rule
// (same currency 1; latest direct on or before; else inverse of latest reverse; no cross rates).
function resolve(from: string, to: string, date: string): number | undefined {
  if (from === to) return 1;
  const latest = (a: string, b: string) =>
    fx.filter((r) => r.from === a && r.to === b && r.date <= date).sort((x, y) => y.date.localeCompare(x.date))[0];
  const direct = latest(from, to);
  if (direct) return direct.rate;
  const rev = latest(to, from);
  return rev ? 1 / rev.rate : undefined;
}

const PAIRS: Array<[string, string]> = [
  ["USD", "SGD"],
  ["EUR", "SGD"],
  ["SGD", "INR"],
  ["USD", "INR"],
  ["EUR", "INR"],
  ["CNY", "INR"],
];

function daysFrom(start: string, end: string): string[] {
  const out: string[] = [];
  for (let d = new Date(`${start}T00:00:00Z`); d.toISOString().slice(0, 10) <= end; d.setUTCDate(d.getUTCDate() + 1)) {
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

describe("fx.json seed (S6.2 AC5)", () => {
  it("has unique ids, positive finite rates, ISO dates and no self pairs", () => {
    expect(new Set(fx.map((r) => r.id)).size).toBe(fx.length);
    for (const r of fx) {
      expect(Number.isFinite(r.rate) && r.rate > 0, r.id).toBe(true);
      expect(r.date, r.id).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.from, r.id).not.toBe(r.to);
    }
  });
  it("has no duplicate (from, to, date) rows, so same-date order never matters", () => {
    const keys = fx.map((r) => `${r.from}>${r.to}@${r.date}`);
    expect(new Set(keys).size).toBe(keys.length);
  });
  it("ids follow fx-FROM-TO-YYYYMMDD", () => {
    for (const r of fx) expect(r.id).toBe(`fx-${r.from}-${r.to}-${r.date.replaceAll("-", "")}`);
  });
  it("every PO currency x book pair resolves on every day from 2026-11-01 to 2026-12-31", () => {
    for (const day of daysFrom("2026-11-01", "2026-12-31")) {
      for (const [from, to] of PAIRS) {
        const rate = resolve(from, to, day);
        expect(rate !== undefined && rate > 0, `${from}->${to} on ${day}`).toBe(true);
      }
    }
  });
  it("nothing resolves the day before 2026-11-01 (boundary)", () => {
    for (const [from, to] of PAIRS) expect(resolve(from, to, "2026-10-31"), `${from}->${to}`).toBeUndefined();
  });
  it("uses the 2026-11-01 rows until the 2026-12-01 rows take over", () => {
    expect(resolve("USD", "INR", "2026-11-30")).toBe(83.2);
    expect(resolve("USD", "INR", "2026-12-01")).toBe(83.4);
    expect(resolve("EUR", "SGD", "2026-12-31")).toBe(1.44);
  });
  it("latestRateToInr results are unchanged by the new rows", () => {
    const expected: Record<string, number> = { INR: 1, USD: 83.6, EUR: 90.4, CNY: 11.6, SGD: 62 };
    for (const [c, r] of Object.entries(expected)) expect(latestRateToInr(fx as never, c), c).toBe(r);
  });
});
