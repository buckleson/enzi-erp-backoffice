import { account } from "./books";
import type { TrialRow } from "./journal";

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

/** Profit and loss from trial balance rows: the movement of each account in the range, on its normal side, in minor units. */
export function profitAndLoss(rows: readonly TrialRow[]): ProfitAndLoss {
  const move = (code: string) => {
    const r = rows.find((x) => x.code === code);
    return r ? r.closing - r.opening : 0;
  };
  const revenue = move("4000") + move("4010") + move("4100") - move("4050");
  const cogs = move("5000") + move("5010");
  const grossMargin = revenue - cogs;
  const ppv = move("5100");
  const expenses = rows.filter((r) => r.code >= "6000" && r.code <= "6899").reduce((n, r) => n + (r.closing - r.opening), 0);
  const fxNet = move("4900") - move("6900");
  const otherIncome = move("4200");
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
export function balanceSheet(rows: readonly TrialRow[], currentYearResult: number): BalanceSheet {
  const total = (type: string) => rows.filter((r) => account(r.code).type === type).reduce((n, r) => n + r.closing, 0);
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
