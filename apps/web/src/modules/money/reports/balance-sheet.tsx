"use client";

import { localToday } from "@enzi/domain/dates";
import { trialBalance } from "@enzi/domain/finance/journal";
import { formatMinor } from "@enzi/domain/finance/money";
import { balanceSheet, profitAndLoss } from "@enzi/domain/finance/statements";
import { Card, ErrorState, Skeleton, formatDateTime } from "@enzi/ui";

import { useMasters } from "../../buying/masters";
import { useChart } from "../chart/data";
import { bookHooks, companyCode, journalHooks, periodHooks } from "../data";
import { COMPANY_IDS } from "../journals/shared";

const ALL = { pageSize: 10_000 } as const;

export function BalanceSheetReport() {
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
        const money = (n: number) => formatMinor(n, ccy);
        const all = journals.data?.items.filter((j) => j.companyId === c) ?? [];
        const from = (periods.data?.items ?? []).filter((p) => p.companyId === c).map((p) => p.start).sort()[0] ?? today;
        const rows = trialBalance(all, { companyId: c, from, to: today }, chart);
        // Result to date: the books have no year-end close, so earlier years' results are included.
        const result = profitAndLoss(rows.map((r) => ({ ...r, opening: 0 })), chart).result;
        const bs = balanceSheet(rows, result, chart);
        const at = all.map((j) => j.at).sort().pop();
        const lines: [string, number][] = [
          ["Assets", bs.assets],
          ["Liabilities", bs.liabilities],
          ["Equity", bs.equity],
          ["Current-year result", bs.currentYearResult],
          ["Difference", bs.difference],
        ];
        return (
          <Card key={c} className="flex flex-col gap-3 p-5" aria-label={`Balance sheet ${companyCode(c)}`}>
            <h2 className="font-display text-lg font-semibold">{company(c)?.name ?? companyCode(c)} ({ccy})</h2>
            <p className="text-sm text-muted-foreground">As at {today} · {at ? `Posted up to ${formatDateTime(at)}` : "Nothing posted yet"}</p>
            <dl className="grid grid-cols-[1fr_auto] gap-1 text-sm">
              {lines.map(([name, n]) => (
                <div key={name} className="contents">
                  <dt>{name}</dt>
                  <dd className="text-right tabular-nums">{money(n)}</dd>
                </div>
              ))}
            </dl>
          </Card>
        );
      })}
    </div>
  );
}
