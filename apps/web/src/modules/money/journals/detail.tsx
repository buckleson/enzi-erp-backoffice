"use client";

import { formatMinor } from "@enzi/domain/finance/money";
import { Badge, Button, Card, CardContent, CardHeader, CardTitle, DataTable, DetailPanel, EmptyState, Skeleton, formatDate } from "@enzi/ui";
import Link from "next/link";
import { useRouter } from "next/navigation";

import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../../buying/masters";
import { useChart } from "../chart/data";
import { bookHooks, journalHooks } from "../data";
import { ReverseDialog } from "./reverse-dialog";
import { sourceKind, sourceLabel, sumCredit, sumDebit } from "./shared";

const ALL = { pageSize: 10_000 } as const;

export function JournalDetail({ id }: { id: string }) {
  const router = useRouter();
  const { company, location } = useMasters();
  const { can } = useSession();
  const live = useChart();
  const q = journalHooks.useOne(id);
  const list = journalHooks.useList(ALL);
  const books = bookHooks.useList(ALL);
  if (q.isPending || list.isPending || live.isPending) return <Skeleton className="h-40 w-full" />;
  const j = q.data;
  if (!j) {
    return (
      <EmptyState
        title="We could not find that journal."
        description="It may have been removed when the demo data was reset."
        action={
          <Button asChild variant="outline">
            <Link href="/money/journals">Back to journals</Link>
          </Button>
        }
      />
    );
  }
  const all = list.data?.items ?? [];
  const ccy = books.data?.items.find((b) => b.companyId === j.companyId)?.currency ?? "INR";
  const reversal = all.find((x) => x.companyId === j.companyId && x.reversalOf === j.number);
  const original = j.reversalOf ? all.find((x) => x.companyId === j.companyId && x.number === j.reversalOf) : undefined;
  const kind = sourceKind(j);
  const link = (n: string) => (
    <Link href={recordHref("journals", n)} className="font-mono font-semibold text-primary-text underline">
      {n}
    </Link>
  );

  return (
    <>
      <PageHeader
        eyebrow="Money"
        title={j.number}
        subtitle={j.memo}
        back={{ label: "Journals", href: "/money/journals" }}
        actions={can("money.post") && <ReverseDialog journal={j} all={all} onDone={(r) => router.push(recordHref("journals", r.number))} />}
      />
      <div className="mt-6 flex flex-col gap-6">
        <DetailPanel
          title="Journal"
          items={[
            { label: "Date", value: formatDate(j.date) },
            { label: "Company", value: company(j.companyId)?.name ?? j.companyId },
            {
              label: "Source",
              value: kind && j.source !== "manual" ? (
                <Link href={recordHref(kind, j.source.id)} className="font-semibold text-primary-text underline">
                  {sourceLabel(j)} {j.source.id}
                </Link>
              ) : (
                sourceLabel(j)
              ),
            },
            { label: "Posted by", value: j.by },
            ...(j.placeholder ? [{ label: "Basis", value: <Badge>Placeholder</Badge> }] : []),
            ...(reversal ? [{ label: "Reversed by", value: link(reversal.number) }] : []),
            ...(j.reversalOf ? [{ label: "Reverses", value: original ? link(original.number) : j.reversalOf }] : []),
          ]}
        />
        <Card>
          <CardHeader>
            <CardTitle>
              <h2>Lines</h2>
            </CardTitle>
          </CardHeader>
          <CardContent>
            <DataTable
              caption="Journal lines"
              data={j.lines}
              emptyText="No lines."
              columns={[
                { id: "account", header: "Account", accessorFn: (l) => `${l.account} ${live.chart.find((a) => a.code === l.account)?.name ?? ""}` },
                { id: "debit", header: "Debit", accessorFn: (l) => l.debit, cell: ({ row: { original: l } }) => (l.debit ? formatMinor(l.debit, ccy) : ""), meta: { numeric: true } },
                { id: "credit", header: "Credit", accessorFn: (l) => l.credit, cell: ({ row: { original: l } }) => (l.credit ? formatMinor(l.credit, ccy) : ""), meta: { numeric: true } },
                { id: "fx", header: "Foreign amount", accessorFn: (l) => (l.fx ? `${l.fx.currency} ${formatMinor(l.fx.amount, l.fx.currency)}` : "") },
                { id: "store", header: "Store", accessorFn: (l) => (l.locationId ? (location(l.locationId)?.name ?? l.locationId) : "–") },
                { id: "memo", header: "Memo", accessorFn: (l) => l.memo ?? "" },
              ]}
            />
            <p className="mt-3 text-sm text-muted-foreground">
              Total debit {formatMinor(sumDebit(j.lines), ccy)} · total credit {formatMinor(sumCredit(j.lines), ccy)}
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
