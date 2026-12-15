import type { TrialRow } from "./journal";
import { balanceSheet, profitAndLoss } from "./statements";

const row = (code: string, closing: number, opening = 0): TrialRow => ({ code, name: code, opening, debit: 0, credit: 0, closing });

describe("profitAndLoss", () => {
  it("adds the lines exactly", () => {
    const p = profitAndLoss([row("4000", 10000), row("4010", 5000), row("4100", 1000), row("4050", 500), row("5000", 6000), row("5010", 500), row("5100", 100), row("6000", 200), row("6100", 300), row("4900", 50), row("6900", 20), row("4200", 70)]);
    expect(p).toEqual({ revenue: 15500, cogs: 6500, grossMargin: 9000, marginPct: 58.1, ppv: 100, expenses: 500, fxNet: 30, otherIncome: 70, result: 8500 });
  });
  it("uses the movement, not the opening balance", () => {
    expect(profitAndLoss([row("4000", 1500, 1000)]).revenue).toBe(500);
  });
  it("an empty period is zeros with no NaN or -0", () => {
    const p = profitAndLoss([]);
    expect(p.marginPct).toBeNull();
    for (const v of [p.revenue, p.cogs, p.grossMargin, p.ppv, p.expenses, p.fxNet, p.otherIncome, p.result]) expect(Object.is(v, 0)).toBe(true);
    expect(Object.is(profitAndLoss([row("5000", 0), row("4050", 0)]).revenue, 0)).toBe(true);
  });
});

describe("balanceSheet", () => {
  it("shows a zero difference when balanced", () => {
    expect(balanceSheet([row("1100", 1000), row("2000", 300), row("3000", 500)], 200)).toEqual({ assets: 1000, liabilities: 300, equity: 500, currentYearResult: 200, difference: 0 });
  });
  it("shows the difference when not", () => {
    expect(balanceSheet([row("1100", 1000)], 0).difference).toBe(1000);
  });
  it("empty is zeros", () => {
    expect(Object.values(balanceSheet([], 0)).every((v) => Object.is(v, 0))).toBe(true);
  });
});
