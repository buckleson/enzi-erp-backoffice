// S6.21 edges: P&L and balance sheet from hand-built journals (plan S6.21 AC 1, 3, 5; BR-E1-19). Sales, returns, IC sales,
// COGS, PPV both signs, gateway fees, FX netting, penalty income; margin % rounding; balance sheet closed by the year's result.
import { describe, expect, it } from "vitest";

import { trialBalance, type Journal, type JournalLine, type TrialRow } from "./journal";
import { balanceSheet, profitAndLoss, type ProfitAndLoss } from "./statements";

const L = (account: string, debit: number, credit: number): JournalLine => ({ account, debit, credit });
let n = 0;
const j = (date: string, lines: JournalLine[], companyId = "co-in"): Journal => ({
  number: `JE-IN-2627-${String(++n).padStart(6, "0")}`,
  companyId,
  date,
  periodId: "p",
  source: "manual",
  memo: "m",
  lines,
  by: "u",
  at: `${date}T05:00:00.000Z`,
});
const row = (code: string, closing: number, opening = 0): TrialRow => ({ code, name: code, opening, debit: 0, credit: 0, closing });
const DEC = { companyId: "co-in", from: "2026-12-01", to: "2026-12-31" };
const pnlOf = (journals: Journal[], range = DEC) => profitAndLoss(trialBalance(journals, range));
const noNegZero = (p: ProfitAndLoss) => {
  for (const [k, v] of Object.entries(p)) if (v !== null) expect(Number.isNaN(v) || Object.is(v, -0), k).toBe(false);
};

// One month of a small book. Expected figures worked out by hand below.
const month: Journal[] = [
  j("2026-12-02", [L("1100", 11800, 0), L("4000", 0, 10000), L("2200", 0, 900), L("2210", 0, 900)]), // store sale with GST
  j("2026-12-03", [L("1140", 5000, 0), L("4010", 0, 5000)]), // online sale
  j("2026-12-04", [L("4050", 1500, 0), L("1100", 0, 1500)]), // sales return
  j("2026-12-05", [L("1250", 3000, 0), L("4100", 0, 3000)]), // IC sale
  j("2026-12-06", [L("5000", 6000, 0), L("1300", 0, 6000)]), // COGS
  j("2026-12-06", [L("5010", 2000, 0), L("1300", 0, 2000)]), // IC cost of sales
  j("2026-12-07", [L("5100", 300, 0), L("2100", 0, 300)]), // PPV unfavourable
  j("2026-12-08", [L("2100", 120, 0), L("5100", 0, 120)]), // PPV favourable
  j("2026-12-09", [L("6100", 250, 0), L("1140", 0, 250)]), // gateway fees
  j("2026-12-10", [L("1100", 80, 0), L("4900", 0, 80)]), // exchange gain
  j("2026-12-11", [L("6900", 200, 0), L("1100", 0, 200)]), // exchange loss
  j("2026-12-12", [L("2000", 400, 0), L("4200", 0, 400)]), // penalty income from a supplier
];

describe("profitAndLoss from hand-built journals (AC 1)", () => {
  it("adds every line exactly: returns reduce revenue, PPV nets both signs, fees are expenses, FX nets gain against loss", () => {
    expect(pnlOf(month)).toEqual({
      revenue: 16500, // 10000 + 5000 + 3000 - 1500
      cogs: 8000,
      grossMargin: 8500,
      marginPct: 51.5, // 8500 / 16500 = 51.515…
      ppv: 180, // 300 - 120
      expenses: 250, // gateway fees only; the exchange loss is not an expense line
      fxNet: -120, // 80 - 200
      otherIncome: 400,
      result: 8350, // 8500 - 180 - 250 - 120 + 400
    });
  });

  it("GST output is not revenue", () => {
    expect(pnlOf(month.slice(0, 1)).revenue).toBe(10000);
  });

  it("a return on its own gives negative revenue, not positive", () => {
    expect(pnlOf([j("2026-12-04", [L("4050", 700, 0), L("1100", 0, 700)])]).revenue).toBe(-700);
  });

  it("a reversed return (credit to 4050) adds revenue back", () => {
    const p = pnlOf([j("2026-12-04", [L("4050", 700, 0), L("1100", 0, 700)]), j("2026-12-05", [L("1100", 700, 0), L("4050", 0, 700)])]);
    expect(Object.is(p.revenue, 0)).toBe(true);
    expect(p.marginPct).toBeNull();
  });

  it("favourable PPV only: ppv is negative and lifts the result", () => {
    const p = pnlOf([j("2026-12-08", [L("2100", 120, 0), L("5100", 0, 120)])]);
    expect(p.ppv).toBe(-120);
    expect(p.result).toBe(120);
  });

  it("an exchange gain only and an exchange loss only", () => {
    expect(pnlOf([j("2026-12-10", [L("1100", 80, 0), L("4900", 0, 80)])])).toMatchObject({ fxNet: 80, expenses: 0, result: 80 });
    expect(pnlOf([j("2026-12-11", [L("6900", 200, 0), L("1100", 0, 200)])])).toMatchObject({ fxNet: -200, expenses: 0, result: -200 });
  });

  it("gain equal to loss nets to exactly 0", () => {
    const p = pnlOf([j("2026-12-10", [L("1100", 80, 0), L("4900", 0, 80)]), j("2026-12-11", [L("6900", 80, 0), L("1100", 0, 80)])]);
    expect(Object.is(p.fxNet, 0)).toBe(true);
  });

  it("expenses take 6000 to 6899 and stop before 6900", () => {
    const p = profitAndLoss([row("5999", 1), row("6000", 10), row("6200", 20), row("6899", 40), row("6900", 1000)]);
    expect(p.expenses).toBe(70);
    expect(p.fxNet).toBe(-1000);
  });

  it("uses the movement in the range, not the closing balance (earlier months are opening)", () => {
    const js = [j("2026-11-20", [L("1100", 900, 0), L("4000", 0, 900)]), j("2026-11-21", [L("4050", 50, 0), L("1100", 0, 50)]), ...month];
    expect(pnlOf(js)).toEqual(pnlOf(month));
  });

  it("journals after the range and of the other book are left out", () => {
    const js = [...month, j("2027-01-01", [L("1100", 999, 0), L("4000", 0, 999)]), j("2026-12-15", [L("1100", 777, 0), L("4000", 0, 777)], "co-sg")];
    expect(pnlOf(js)).toEqual(pnlOf(month));
  });

  it("minor units stay exact at large values", () => {
    const big = 900_719_925_474_099; // 9.0e14 minor units
    const p = pnlOf([j("2026-12-02", [L("1100", big, 0), L("4000", 0, big)]), j("2026-12-03", [L("5000", 1, 0), L("1300", 0, 1)])]);
    expect(p.revenue).toBe(big);
    expect(p.grossMargin).toBe(big - 1);
    expect(Number.isSafeInteger(p.result)).toBe(true);
  });
});

describe("margin % (AC 1)", () => {
  const m = (revenue: number, cogs: number) => profitAndLoss([row("4000", revenue), row("5000", cogs)]).marginPct;
  it.each([
    [3, 1, 66.7], // 66.666…
    [3, 2, 33.3], // 33.333…
    [8, 7, 12.5], // exact
    [2000, 1999, 0.1], // 0.05 rounds up
    [10000, 8765, 12.4], // 12.35 with float error stays one decimal
    [1000, 1500, -50],
    [1000, 0, 100],
    [1000, 1000, 0],
  ])("revenue %d, COGS %d → %d", (revenue, cogs, pct) => {
    const got = m(revenue, cogs);
    expect(got).toBeCloseTo(pct, 10);
    expect(String(got)).toMatch(/^-?\d+(\.\d)?$/); // never more than one decimal
  });

  it("a tiny negative margin that rounds to zero is 0, not -0", () => {
    expect(Object.is(m(2000, 2001), 0)).toBe(true); // -0.05% → 0.0
  });

  it("revenue 0 → null margin even with COGS (gross margin is still the loss)", () => {
    const p = profitAndLoss([row("5000", 400)]);
    expect(p.marginPct).toBeNull();
    expect(p.grossMargin).toBe(-400);
  });

  it("revenue that nets to 0 (sales equal to returns) → null margin", () => {
    expect(profitAndLoss([row("4000", 500), row("4050", 500)]).marginPct).toBeNull();
  });
});

describe("empty and zero periods (AC 5)", () => {
  it("no journals → zeros, null margin, no NaN or -0", () => {
    const p = pnlOf([]);
    expect(p).toEqual({ revenue: 0, cogs: 0, grossMargin: 0, marginPct: null, ppv: 0, expenses: 0, fxNet: 0, otherIncome: 0, result: 0 });
    noNegZero(p);
  });

  it("rows that are all -0 come out as +0", () => {
    const codes = ["4000", "4010", "4050", "4100", "4200", "4900", "5000", "5010", "5100", "6000", "6100", "6900"];
    noNegZero(profitAndLoss(codes.map((c) => row(c, -0))));
    noNegZero(profitAndLoss(codes.map((c) => row(c, 0, -0))));
  });

  it("a range with movement that cancels out (journal and its reversal) is zeros", () => {
    const sale = [L("1100", 500, 0), L("4000", 0, 500)];
    const p = pnlOf([j("2026-12-02", sale), j("2026-12-03", sale.map((l) => L(l.account, l.credit, l.debit)))]);
    noNegZero(p);
    expect(p.result).toBe(0);
  });

  it("an inverted range (from after to) is zeros", () => {
    noNegZero(pnlOf(month, { companyId: "co-in", from: "2026-12-31", to: "2026-12-01" }));
    expect(pnlOf(month, { companyId: "co-in", from: "2026-12-31", to: "2026-12-01" }).revenue).toBe(0);
  });
});

describe("balanceSheet (AC 3)", () => {
  const capital = j("2026-04-01", [L("1100", 50000, 0), L("3000", 0, 50000)]);
  const fy = { companyId: "co-in", from: "2026-04-01", to: "2026-12-31" };
  const yearResult = (js: Journal[]) => profitAndLoss(trialBalance(js, fy).map((r) => ({ ...r, opening: 0 }))).result;

  it("balanced journals including P&L accounts: the year's result closes the gap to 0", () => {
    const js = [capital, ...month];
    const rows = trialBalance(js, fy);
    const result = yearResult(js);
    expect(result).toBe(8350);
    const bs = balanceSheet(rows, result);
    // Assets: 1100 (50000 + 11800 - 1500 + 80 - 200) + 1140 (5000 - 250) + 1250 3000 + 1300 -8000.
    expect(bs.assets).toBe(60180 + 4750 + 3000 - 8000);
    // Liabilities: GST 1800, GRNI 300 - 120, payables -400.
    expect(bs.liabilities).toBe(1800 + 180 - 400);
    expect(bs.equity).toBe(50000);
    expect(bs.currentYearResult).toBe(8350);
    expect(Object.is(bs.difference, 0)).toBe(true);
  });

  it("leaving the result out shows it as the difference", () => {
    expect(balanceSheet(trialBalance([capital, ...month], fy), 0).difference).toBe(8350);
  });

  it("a loss year still balances (negative result)", () => {
    const js = [capital, j("2026-06-01", [L("6100", 900, 0), L("1100", 0, 900)]), j("2026-06-02", [L("6900", 100, 0), L("1100", 0, 100)])];
    const bs = balanceSheet(trialBalance(js, fy), yearResult(js));
    expect(bs.currentYearResult).toBe(-1000);
    expect(bs.difference).toBe(0);
  });

  it("balances brought in from before the range still count (closing, not movement)", () => {
    const early = j("2025-06-01", [L("1100", 7000, 0), L("3100", 0, 7000)]);
    const js = [early, capital, ...month];
    const bs = balanceSheet(trialBalance(js, fy), yearResult(js));
    expect(bs.equity).toBe(57000);
    expect(bs.difference).toBe(0);
  });

  it("an overdrawn bank (credit balance on an asset) lowers assets", () => {
    const js = [j("2026-05-01", [L("6100", 300, 0), L("1100", 0, 300)])];
    const bs = balanceSheet(trialBalance(js, fy), yearResult(js));
    expect(bs.assets).toBe(-300);
    expect(bs.difference).toBe(0);
  });

  it("an unbalanced journal shows the gap as the difference, both signs", () => {
    const js = [capital, j("2026-07-01", [L("1100", 1000, 0), L("3000", 0, 900)])];
    expect(balanceSheet(trialBalance(js, fy), yearResult(js)).difference).toBe(100);
    const js2 = [capital, j("2026-07-01", [L("1100", 900, 0), L("3000", 0, 1000)])];
    expect(balanceSheet(trialBalance(js2, fy), yearResult(js2)).difference).toBe(-100);
  });

  it("P&L rows are not counted as assets, liabilities or equity", () => {
    const bs = balanceSheet([row("4000", 500), row("5000", 200), row("4050", 50)], 0);
    expect(bs).toEqual({ assets: 0, liabilities: 0, equity: 0, currentYearResult: 0, difference: 0 });
  });

  it("empty and -0 inputs are zeros with no -0", () => {
    for (const bs of [balanceSheet([], 0), balanceSheet([], -0), balanceSheet([row("1100", -0), row("2000", -0), row("3000", -0)], -0)]) {
      for (const [k, v] of Object.entries(bs)) expect(Object.is(v, 0), k).toBe(true);
    }
  });
});
