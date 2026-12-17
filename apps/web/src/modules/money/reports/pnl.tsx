"use client";

import { localToday } from "@enzi/domain/dates";
import type { Journal } from "@enzi/domain/finance/journal";
import { trialBalance } from "@enzi/domain/finance/journal";
import { formatMinor } from "@enzi/domain/finance/money";
import { profitAndLoss, type ProfitAndLoss } from "@enzi/domain/finance/statements";
import type { ChartAccount } from "@enzi/domain/finance/books";
import { Card, ErrorState, Skeleton, formatDateTime } from "@enzi/ui";

import { useMasters } from "../../buying/masters";
import { useChart } from "../chart/data";
import { bookHooks, companyCode, fiscalYearCode, journalHooks, periodHooks } from "../data";
import { COMPANY_IDS } from "../journals/shared";

const ALL = { pageSize: 10_000 } as const;

type PeriodLike = { companyId: string; fiscalYear: number; start: string; end: string };
export type PnlColumn = { label: string; period: string; pnl: ProfitAndLoss };
export type PnlPack = { columns: PnlColumn[]; postedUpTo?: string };

/** This month, last month and the fiscal year to date for one company, with the time of its latest journal (BR-E1-19). */
export function pnlPack(journals: readonly Journal[], periods: readonly PeriodLike[], companyId: string, today: string, chart?: readonly ChartAccount[]): PnlPack {
  const mine = periods.filter((p) => p.companyId === companyId).sort((a, b) => a.start.localeCompare(b.start));
  const i = mine.findIndex((p) => p.start <= today && today <= p.end);
  const cur = i >= 0 ? mine[i] : undefined;
  const prev = i > 0 ? mine[i - 1] : undefined;
  const first = cur ? mine.find((p) => p.fiscalYear === cur.fiscalYear) : undefined;
  const of = (from?: string, to?: string) => profitAndLoss(from && to ? trialBalance(journals, { companyId, from, to }, chart) : [], chart);
  const at = journals.filter((j) => j.companyId === companyId).map((j) => j.at).sort().pop();
  return {
    columns: [
      { label: "This month", period: cur ? cur.start.slice(0, 7) : "No period", pnl: of(cur?.start, cur?.end) },
      { label: "Last month", period: prev ? prev.start.slice(0, 7) : "No period", pnl: of(prev?.start, prev?.end) },
      { label: "Fiscal year to date", period: cur ? `Fiscal year ${fiscalYearCode(cur.fiscalYear)}` : "No period", pnl: of(first?.start, cur?.end) },
    ],
    postedUpTo: at,
  };
}

export function PnlReport() {
  const { company } = useMasters();
  const { chart, isPending: chartPending } = useChart();
  const journals = journalHooks.useList(ALL);
  const periods = periodHooks.useList(ALL);
  const books = bookHooks.useList(ALL);
  if (journals.isError || periods.isError) return <ErrorState message="The journals could not be loaded." onRetry={() => void journals.refetch()} />;
  if (chartPending || journals.isPending || periods.isPending || books.isPending) return <Skeleton className="h-40 w-full" aria-busy />;
  const today = localToday();
  return (
    <div className="flex flex-col gap-6">
      {COMPANY_IDS.map((c) => {
        const ccy = books.data?.items.find((b) => b.companyId === c)?.currency ?? "INR";
        const pack = pnlPack(journals.data?.items ?? [], periods.data?.items ?? [], c, today, chart);
        const money = (n: number) => formatMinor(n, ccy);
        const lines: [string, (p: ProfitAndLoss) => string][] = [
          ["Revenue", (p) => money(p.revenue)],
          ["Cost of goods sold", (p) => money(p.cogs)],
          ["Gross margin", (p) => money(p.grossMargin)],
          ["Margin %", (p) => (p.marginPct === null ? "–" : `${p.marginPct.toFixed(1)}%`)],
          ["Purchase price variance", (p) => money(p.ppv)],
          ["Expenses", (p) => money(p.expenses)],
          ["Exchange, net", (p) => money(p.fxNet)],
          ["Other income", (p) => money(p.otherIncome)],
          ["Result", (p) => money(p.result)],
        ];
        return (
          <Card key={c} className="flex flex-col gap-3 p-5" aria-label={`Profit and loss ${companyCode(c)}`}>
            <h2 className="font-display text-lg font-semibold">{company(c)?.name ?? companyCode(c)} ({ccy})</h2>
            <p className="text-sm text-muted-foreground">{pack.postedUpTo ? `Posted up to ${formatDateTime(pack.postedUpTo)}` : "Nothing posted yet"}</p>
            <table className="w-full text-sm">
              <thead>
                <tr className="text-left">
                  <th scope="col">Line</th>
                  {pack.columns.map((col) => (
                    <th key={col.label} scope="col" className="text-right">
                      {col.label}
                      <br />
                      <span className="font-normal text-muted-foreground">{col.period}</span>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {lines.map(([name, f]) => (
                  <tr key={name}>
                    <th scope="row" className="text-left font-normal">{name}</th>
                    {pack.columns.map((col) => (
                      <td key={col.label} className="text-right tabular-nums">{f(col.pnl)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </Card>
        );
      })}
    </div>
  );
}
