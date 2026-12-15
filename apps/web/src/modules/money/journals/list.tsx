"use client";

import { keptUntil } from "@enzi/domain/finance/export";
import { localToday } from "@enzi/domain/dates";
import { formatMinor } from "@enzi/domain/finance/money";
import { isReversed } from "@enzi/domain/finance/journal";
import { Button, DataTable, ErrorState, Field, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, StatusPill, formatDate } from "@enzi/ui";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";

import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../../buying/masters";
import { bookHooks, companyCode, draftHooks, journalHooks, periodHooks } from "../data";
import { COMPANY_IDS, sourceLabel, sumDebit } from "./shared";

const ALL = { pageSize: 10_000 } as const;

function Filter({ id, label, value, onChange, options }: { id: string; label: string; value: string; onChange: (v: string) => void; options: { value: string; label: string }[] }) {
  return (
    <Field label={label} htmlFor={id}>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-48">
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.value} value={o.value}>
              {o.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </Field>
  );
}

export function JournalList() {
  const { company } = useMasters();
  const router = useRouter();
  const { can } = useSession();
  const [companyId, setCompanyId] = useState("all");
  const [periodId, setPeriodId] = useState("all");
  const [source, setSource] = useState("all");
  const journals = journalHooks.useList(ALL);
  const drafts = draftHooks.useList(ALL);
  const books = bookHooks.useList(ALL);
  const periods = periodHooks.useList(ALL);

  const all = journals.data?.items ?? [];
  const currency = (cid: string) => books.data?.items.find((b) => b.companyId === cid)?.currency ?? "INR";
  const types = [...new Set(all.map((j) => sourceLabel(j)))].sort();
  const periodOptions = (periods.data?.items ?? []).filter((p) => companyId === "all" || p.companyId === companyId);
  const rows = all
    .filter((j) => (companyId === "all" || j.companyId === companyId) && (periodId === "all" || j.periodId === periodId) && (source === "all" || sourceLabel(j) === source))
    .sort((a, b) => b.date.localeCompare(a.date) || b.number.localeCompare(a.number));
  const myDrafts = (drafts.data?.items ?? []).filter((d) => companyId === "all" || d.companyId === companyId);

  const today = localToday();
  const nowIn = (periods.data?.items ?? []).find((p) => p.start <= today && today <= p.end);
  const fyEnd = nowIn && (periods.data?.items ?? []).filter((p) => p.companyId === nowIn.companyId && p.fiscalYear === nowIn.fiscalYear).map((p) => p.end).sort().pop();

  return (
    <>
      <PageHeader
        eyebrow="Money"
        title="Journals"
        subtitle="Every posting in the books. A posted journal is never edited; a mistake is reversed."
        actions={
          <div className="flex gap-2">
            <Button asChild variant="outline">
              <Link href="/money/journals/trial-balance">Trial balance</Link>
            </Button>
            {can("money.post") && (
              <Button asChild>
                <Link href="/money/journals/manual">
                  <Plus aria-hidden strokeWidth={1.75} />
                  New manual journal
                </Link>
              </Button>
            )}
          </div>
        }
      />
      <p className="mt-4 text-sm text-muted-foreground">
        Kept 8 years{fyEnd ? ` (until ${formatDate(keptUntil(fyEnd))} ${keptUntil(fyEnd).slice(0, 4)})` : ""}; posted entries cannot be edited or deleted
      </p>
      <div className="mt-6 flex flex-wrap gap-4">
        <Filter
          id="jf-company"
          label="Company"
          value={companyId}
          onChange={(v) => {
            setCompanyId(v);
            setPeriodId("all");
          }}
          options={[{ value: "all", label: "Both companies" }, ...COMPANY_IDS.map((c) => ({ value: c, label: company(c)?.name ?? companyCode(c) }))]}
        />
        <Filter id="jf-period" label="Period" value={periodId} onChange={setPeriodId} options={[{ value: "all", label: "All periods" }, ...periodOptions.map((p) => ({ value: p.id, label: `${companyCode(p.companyId)} ${p.start.slice(0, 7)}` }))]} />
        <Filter id="jf-source" label="Source" value={source} onChange={setSource} options={[{ value: "all", label: "All sources" }, ...types.map((t) => ({ value: t, label: t }))]} />
      </div>
      <div className="mt-6 flex flex-col gap-6">
        {myDrafts.length > 0 && (
          <section>
            <h2 className="mb-2 font-display text-lg font-bold">Drafts</h2>
            <DataTable
              caption="Drafts"
              data={myDrafts}
              emptyText="No draft."
              columns={[
                {
                  id: "memo",
                  header: "Draft",
                  accessorFn: (d) => d.memo || "(no memo)",
                  cell: ({ row: { original: d } }) => (
                    <Link href={`/money/journals/manual?id=${encodeURIComponent(d.id)}`} className="font-semibold text-primary-text underline">
                      {d.memo || "(no memo)"}
                    </Link>
                  ),
                },
                { id: "company", header: "Company", accessorFn: (d) => companyCode(d.companyId) },
                { id: "date", header: "Date", accessorFn: (d) => d.date, cell: ({ row: { original: d } }) => (d.date ? formatDate(d.date) : "") },
                { id: "debit", header: "Debit", accessorFn: (d) => sumDebit(d.lines), cell: ({ row: { original: d } }) => formatMinor(sumDebit(d.lines), currency(d.companyId)), meta: { numeric: true } },
              ]}
            />
          </section>
        )}
        {journals.isError ? (
          <ErrorState message="The journals could not be loaded." onRetry={() => void journals.refetch()} />
        ) : (
          <DataTable
            caption="Posted journals, newest first"
            data={rows}
            loading={journals.isPending}
            searchable
            emptyText="No journal matches."
            onRowClick={(j) => router.push(recordHref("journals", j.number))}
            columns={[
              {
                id: "number",
                header: "Number",
                accessorFn: (j) => j.number,
                cell: ({ row: { original: j } }) => (
                  <Link href={recordHref("journals", j.number)} className="font-mono font-semibold text-primary-text underline">
                    {j.number}
                  </Link>
                ),
              },
              { id: "date", header: "Date", accessorFn: (j) => j.date, cell: ({ row: { original: j } }) => formatDate(j.date) },
              { id: "memo", header: "Memo", accessorFn: (j) => j.memo },
              { id: "source", header: "Source", accessorFn: (j) => sourceLabel(j) },
              {
                id: "debit",
                header: "Debit total",
                accessorFn: (j) => sumDebit(j.lines),
                cell: ({ row: { original: j } }) => formatMinor(sumDebit(j.lines), currency(j.companyId)),
                meta: { numeric: true },
              },
              {
                id: "reversed",
                header: "",
                accessorFn: (j) => (isReversed(j, all) ? "Reversed" : ""),
                cell: ({ row: { original: j } }) => (isReversed(j, all) ? <StatusPill tone="neutral">Reversed</StatusPill> : null),
              },
            ]}
          />
        )}
      </div>
    </>
  );
}
