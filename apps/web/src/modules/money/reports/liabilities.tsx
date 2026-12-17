"use client";

import { localToday } from "@enzi/domain/dates";
import { monthlySummaryTable, journalLinesTable } from "@enzi/domain/finance/export";
import { trialBalance } from "@enzi/domain/finance/journal";
import { pointExpiryBuckets, pointsCheck, storeCreditCheck, type LiabilityCheck } from "@enzi/domain/finance/liabilities";
import { formatMinor } from "@enzi/domain/finance/money";
import { Button, Card, ErrorState, Skeleton } from "@enzi/ui";

import { useMasters } from "../../buying/masters";
import { downloadCsv, toCsv } from "../../buying/reports/csv";
import { goLiveOf } from "../posting";
import { creditHooks, pointsHooks } from "../../selling/customers/data";
import { useChart } from "../chart/data";
import { bookHooks, companyCode, fiscalYearCode, journalHooks, periodHooks } from "../data";
import { COMPANY_IDS } from "../journals/shared";

const ALL = { pageSize: 10_000 } as const;
/** The customer records (store credit, points) belong to the India book. */
const CUSTOMER_BOOK = "co-in";

export function LiabilitiesReport() {
  const { company } = useMasters();
  const { chart, isPending: chartPending } = useChart();
  const journals = journalHooks.useList(ALL);
  const periods = periodHooks.useList(ALL);
  const books = bookHooks.useList(ALL);
  const credit = creditHooks.useList(ALL);
  const points = pointsHooks.useList(ALL);
  if (journals.isError || periods.isError || credit.isError || points.isError) return <ErrorState message="The liabilities could not be loaded." onRetry={() => void journals.refetch()} />;
  if (chartPending || journals.isPending || periods.isPending || books.isPending || credit.isPending || points.isPending) return <Skeleton className="h-40 w-full" aria-busy />;
  const today = localToday();
  const creditEntries = credit.data?.items ?? [];
  const pointEntries = points.data?.items ?? [];
  const buckets = pointExpiryBuckets(pointEntries, today);

  const checkRow = (name: string, c: LiabilityCheck, extra?: React.ReactNode) => (
    <div key={name} className="contents">
      <dt>{name}</dt>
      <dd className="text-right tabular-nums">
        Ledger {formatMinor(c.gl, "INR")} · Customers {formatMinor(c.subledger, "INR")} · Difference {formatMinor(c.difference, "INR")}
        {c.difference !== 0 && extra}
      </dd>
    </div>
  );

  return (
    <div className="flex flex-col gap-6">
      {COMPANY_IDS.map((c) => {
        const book = books.data?.items.find((b) => b.companyId === c);
        const ccy = book?.currency ?? "INR";
        const mine = journals.data?.items.filter((j) => j.companyId === c) ?? [];
        const myPeriods = (periods.data?.items ?? []).filter((p) => p.companyId === c);
        const from = myPeriods.map((p) => p.start).sort()[0] ?? today;
        const rows = trialBalance(mine, { companyId: c, from, to: today }, chart);
        const goLive = goLiveOf(periods.data?.items ?? [], c, mine);
        const years = [...new Set(myPeriods.map((p) => p.fiscalYear))].sort();
        const exportYear = (fy: number, kind: "lines" | "summary") => {
          const ps = myPeriods.filter((p) => p.fiscalYear === fy).sort((a, b) => a.start.localeCompare(b.start));
          const range = { from: ps[0].start, to: ps[ps.length - 1].end };
          const t = kind === "lines" ? journalLinesTable(mine, c, range, ccy) : monthlySummaryTable(mine, c, range, ccy);
          downloadCsv(`${companyCode(c)}-${fiscalYearCode(fy)}-${kind === "lines" ? "journal-lines" : "monthly-summary"}.csv`, toCsv(t.head, t.rows));
        };
        return (
          <Card key={c} className="flex flex-col gap-3 p-5" aria-label={`Liabilities ${companyCode(c)}`}>
            <h2 className="font-display text-lg font-semibold">{company(c)?.name ?? companyCode(c)} ({ccy})</h2>
            {c === CUSTOMER_BOOK ? (
              <>
                <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
                  {checkRow("Store credit (2400)", storeCreditCheck(rows, creditEntries), goLive && (() => {
                    // Exact: the credit left from events dated before go-live is opening history; the rest of the difference is unexplained.
                    const before = storeCreditCheck([], creditEntries.filter((e) => e.at < goLive)).subledger;
                    return <span className="block text-muted-foreground">Before go-live ({goLive}), not posted: {formatMinor(-before, "INR")} · Unexplained: {formatMinor(storeCreditCheck(rows, creditEntries).difference + before, "INR")}</span>;
                  })())}
                  {checkRow("Points (2410)", pointsCheck(rows, pointEntries, today), goLive && [...creditEntries, ...pointEntries].some((e) => e.at < goLive) && <span className="block text-muted-foreground">Includes balances from before go-live ({goLive}), which are not posted</span>)}
                </dl>
                <p className="text-sm">
                  Points expiring: within 30 days {buckets.within30} · 31 to 60 days {buckets.within60} · 61 to 90 days {buckets.within90} · later {buckets.later}
                </p>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">No customer records are kept for this book.</p>
            )}
            <h3 className="font-semibold">Export for the accounting package</h3>
            {years.length === 0 ? (
              <p className="text-sm text-muted-foreground">No fiscal year yet.</p>
            ) : (
              <ul className="flex flex-col gap-2">
                {years.map((fy) => (
                  <li key={fy} className="flex flex-wrap items-center gap-2 text-sm">
                    <span>Fiscal year {fiscalYearCode(fy)}</span>
                    <Button variant="outline" onClick={() => exportYear(fy, "lines")}>Journal lines CSV {fiscalYearCode(fy)}</Button>
                    <Button variant="outline" onClick={() => exportYear(fy, "summary")}>Monthly summary CSV {fiscalYearCode(fy)}</Button>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        );
      })}
    </div>
  );
}
