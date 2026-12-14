"use client";

import { localToday } from "@enzi/domain/dates";
import { trialBalance } from "@enzi/domain/finance/journal";
import { formatMinor } from "@enzi/domain/finance/money";
import { DataTable, ErrorState, Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@enzi/ui";
import { useState } from "react";

import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../../buying/masters";
import { bookHooks, companyCode, fiscalYearCode, journalHooks, periodHooks } from "../data";
import { COMPANY_IDS } from "./shared";

const ALL = { pageSize: 10_000 } as const;

export function TrialBalance() {
  const { company } = useMasters();
  const [companyId, setCompanyId] = useState<string>(COMPANY_IDS[0]);
  const [scope, setScope] = useState("");
  const journals = journalHooks.useList(ALL);
  const periods = periodHooks.useList(ALL);
  const books = bookHooks.useList(ALL);

  const mine = (periods.data?.items ?? []).filter((p) => p.companyId === companyId).sort((a, b) => a.start.localeCompare(b.start));
  const years = [...new Set(mine.map((p) => p.fiscalYear))];
  const todayPeriod = mine.find((p) => p.start <= localToday() && localToday() <= p.end);
  const chosen = scope || (todayPeriod ? `fy:${todayPeriod.fiscalYear}` : years[0] !== undefined ? `fy:${years[0]}` : "");
  const inScope = chosen.startsWith("fy:") ? mine.filter((p) => p.fiscalYear === Number(chosen.slice(3))) : mine.filter((p) => p.id === chosen);
  const range = inScope.length > 0 ? { companyId, from: inScope[0]!.start, to: inScope[inScope.length - 1]!.end } : undefined;
  const rows = range ? trialBalance(journals.data?.items ?? [], range) : [];
  const ccy = books.data?.items.find((b) => b.companyId === companyId)?.currency ?? "INR";
  const totalDebit = rows.reduce((n, r) => n + r.debit, 0);
  const totalCredit = rows.reduce((n, r) => n + r.credit, 0);
  const money = (n: number) => formatMinor(n, ccy);

  return (
    <>
      <PageHeader eyebrow="Money" title="Trial balance" subtitle="Balance of every account that moved, by company and period." back={{ label: "Journals", href: "/money/journals" }} />
      <div className="mt-6 flex flex-wrap gap-4">
        <Field label="Company" htmlFor="tb-company">
          <Select
            value={companyId}
            onValueChange={(v) => {
              setCompanyId(v);
              setScope("");
            }}
          >
            <SelectTrigger id="tb-company" className="w-48">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {COMPANY_IDS.map((c) => (
                <SelectItem key={c} value={c}>
                  {company(c)?.name ?? companyCode(c)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Period" htmlFor="tb-period">
          <Select value={chosen} onValueChange={setScope}>
            <SelectTrigger id="tb-period" className="w-56">
              <SelectValue placeholder="No period" />
            </SelectTrigger>
            <SelectContent>
              {years.map((y) => (
                <SelectItem key={y} value={`fy:${y}`}>
                  {`Fiscal year ${fiscalYearCode(y)} to date`}
                </SelectItem>
              ))}
              {mine.map((p) => (
                <SelectItem key={p.id} value={p.id}>
                  {p.start.slice(0, 7)}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
      </div>
      <div className="mt-6">
        {journals.isError ? (
          <ErrorState message="The journals could not be loaded." onRetry={() => void journals.refetch()} />
        ) : (
          <DataTable
            caption="Trial balance"
            data={rows}
            loading={journals.isPending}
            emptyText="No account moved in this period."
            columns={[
              { id: "account", header: "Account", accessorFn: (r) => `${r.code} ${r.name}` },
              { id: "opening", header: "Opening", accessorFn: (r) => r.opening, cell: ({ row: { original: r } }) => money(r.opening), meta: { numeric: true } },
              { id: "debit", header: "Debit", accessorFn: (r) => r.debit, cell: ({ row: { original: r } }) => money(r.debit), meta: { numeric: true } },
              { id: "credit", header: "Credit", accessorFn: (r) => r.credit, cell: ({ row: { original: r } }) => money(r.credit), meta: { numeric: true } },
              { id: "closing", header: "Closing", accessorFn: (r) => r.closing, cell: ({ row: { original: r } }) => money(r.closing), meta: { numeric: true } },
            ]}
          />
        )}
        {rows.length > 0 && (
          <p className="mt-3 text-sm font-semibold" data-testid="tb-totals">
            Total debit {money(totalDebit)} · Total credit {money(totalCredit)} · {totalDebit === totalCredit ? "Balanced" : "Out of balance"}
          </p>
        )}
      </div>
    </>
  );
}
