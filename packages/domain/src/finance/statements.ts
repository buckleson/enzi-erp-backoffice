import { STARTER_CHART, type ChartAccount } from "./books";
import { trialBalance, type Journal, type JournalLine, type TrialRow } from "./journal";

export type ProfitAndLoss = {
  revenue: number;
  cogs: number;
  grossMargin: number;
  /** Gross margin over revenue, one decimal; null when there is no revenue. */
  marginPct: number | null;
  ppv: number;
  expenses: number;
  fxNet: number;
  otherIncome: number;
  result: number;
};

const z = (n: number) => n + 0; // never -0

/** Profit and loss from trial balance rows: the movement of each account in the range, on its normal side, by sub-type, in minor units. */
export function profitAndLoss(rows: readonly TrialRow[], chart: readonly ChartAccount[] = STARTER_CHART): ProfitAndLoss {
  // A code the chart lacks keeps the old rule: 6000-6899 is an operating expense.
  const subOf = (code: string) => chart.find((c) => c.code === code)?.subType ?? (code >= "6000" && code <= "6899" ? "operating-expense" : undefined);
  const sub = (subType: string) => rows.reduce((n, r) => (subOf(r.code) === subType ? n + (r.closing - r.opening) : n), 0);
  const revenue = sub("sales") - sub("sales-returns");
  const cogs = sub("cost-of-sales");
  const grossMargin = revenue - cogs;
  const ppv = sub("price-variance");
  const expenses = sub("operating-expense");
  const fxNet = sub("exchange-gain") - sub("exchange-loss");
  const otherIncome = sub("other-income");
  const pct = revenue === 0 ? null : Math.round((grossMargin / revenue) * 1000) / 10;
  return {
    revenue: z(revenue),
    cogs: z(cogs),
    grossMargin: z(grossMargin),
    marginPct: pct === null ? null : z(pct),
    ppv: z(ppv),
    expenses: z(expenses),
    fxNet: z(fxNet),
    otherIncome: z(otherIncome),
    result: z(grossMargin - ppv - expenses + fxNet + otherIncome),
  };
}

export type BalanceSheet = {
  assets: number;
  liabilities: number;
  equity: number;
  currentYearResult: number;
  /** Assets less liabilities, equity and the current-year result; 0 when balanced. */
  difference: number;
};

/** Balance sheet from the closing balances of the trial balance rows. */
export function balanceSheet(rows: readonly TrialRow[], currentYearResult: number, chart: readonly ChartAccount[] = STARTER_CHART): BalanceSheet {
  const total = (type: string) => rows.filter((r) => chart.find((c) => c.code === r.code)?.type === type).reduce((n, r) => n + r.closing, 0);
  const assets = total("asset");
  const liabilities = total("liability");
  const equity = total("equity");
  return {
    assets: z(assets),
    liabilities: z(liabilities),
    equity: z(equity),
    currentYearResult: z(currentYearResult),
    difference: z(assets - liabilities - equity - currentYearResult),
  };
}

export type StorePnlColumn = { key: string; pnl: ProfitAndLoss };

/** P&L per store (given order), then "none" (not by store) and "total"; stores + none = total for every field but marginPct. */
export function storePnl(
  journals: readonly Journal[],
  range: { companyId: string; from: string; to: string },
  storeIds: readonly string[],
  chart: readonly ChartAccount[] = STARTER_CHART,
): StorePnlColumn[] {
  const col = (key: string, js: readonly Journal[], locationId?: string | null): StorePnlColumn => ({
    key,
    pnl: profitAndLoss(trialBalance(js, locationId === undefined ? range : { ...range, locationId }, chart), chart),
  });
  // A tag on a location that is not in `storeIds` counts as not by store, so the columns always add up.
  const known = new Set(storeIds);
  const folded = journals.map((j) => ({
    ...j,
    lines: j.lines.map((l) => {
      if (l.locationId === undefined || known.has(l.locationId)) return l;
      const { locationId: _drop, ...rest } = l;
      return rest;
    }),
  }));
  return [...storeIds.map((id) => col(id, folded, id)), col("none", folded, null), col("total", journals)];
}

/** A copy of the draft with `locationId` on its income and expense lines only. */
export function tagStore<T extends { lines: readonly JournalLine[] }>(draft: T, locationId: string, chart: readonly ChartAccount[] = STARTER_CHART): T {
  return {
    ...draft,
    lines: draft.lines.map((l) => {
      const type = chart.find((c) => c.code === l.account)?.type;
      return type === "income" || type === "expense" ? { ...l, locationId } : l;
    }),
  };
}
