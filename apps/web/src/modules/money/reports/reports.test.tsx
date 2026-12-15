import type { Journal } from "@enzi/domain/finance/journal";

import { pnlPack } from "./pnl";

const periods = [
  { companyId: "co-sg", fiscalYear: 2026, start: "2026-11-01", end: "2026-11-30" },
  { companyId: "co-sg", fiscalYear: 2026, start: "2026-12-01", end: "2026-12-31" },
  { companyId: "co-sg", fiscalYear: 2026, start: "2026-04-01", end: "2026-04-30" },
];
const j = (date: string, at: string, credit: number): Journal => ({
  number: `JE-${date}`,
  companyId: "co-sg",
  date,
  periodId: "p",
  source: "manual",
  memo: "",
  lines: [
    { account: "1100", debit: credit, credit: 0 },
    { account: "4000", debit: 0, credit },
  ],
  by: "u",
  at,
});

describe("pnlPack", () => {
  it("splits this month, last month and the fiscal year; names the period and the latest posting", () => {
    const pack = pnlPack([j("2026-12-02", "2026-12-02T05:00:00Z", 300), j("2026-11-10", "2026-11-10T05:00:00Z", 200), j("2026-04-10", "2026-04-10T05:00:00Z", 100)], periods, "co-sg", "2026-12-14");
    expect(pack.columns.map((c) => [c.period, c.pnl.revenue])).toEqual([["2026-12", 300], ["2026-11", 200], ["Fiscal year 2627", 600]]);
    expect(pack.postedUpTo).toBe("2026-12-02T05:00:00Z");
  });
  it("no period or no journals gives zeros", () => {
    const pack = pnlPack([], periods, "co-in", "2026-12-14");
    expect(pack.postedUpTo).toBeUndefined();
    expect(pack.columns.every((c) => c.period === "No period" && Object.is(c.pnl.result, 0))).toBe(true);
  });
});
