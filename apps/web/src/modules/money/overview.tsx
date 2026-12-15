"use client";

import { localToday } from "@enzi/domain/dates";
import type { PaymentRun } from "@enzi/domain/finance/payment-run";
import { Button, ErrorState, KpiStrip, KpiStripItem, StatusPill } from "@enzi/ui";
import { useMemo, useState } from "react";

import { useSession } from "@/src/data/session";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../buying/masters";
import { Exceptions } from "./exceptions";
import { runHooks } from "./payment-runs/data";
import { pendingPostings, usePostNewEvents, usePostingData, type Pending, type PostingData, type PostingException, type PostRun } from "./posting";

export type BookFigures = {
  companyId: string;
  pending: number;
  /** ISO time of the newest journal, if any. */
  lastPostedAt?: string;
  dueThisWeek: number;
  overdue: number;
  /** Payment runs still waiting for approval (drafts). */
  runsAwaitingApproval: number;
  openPeriods: number;
};

const addDays = (day: string, n: number): string => {
  const [y, m, d] = day.split("-").map(Number);
  const t = new Date(y!, m! - 1, d! + n);
  return localToday(t);
};

/** One book's numbers. An invoice belongs to the book of its purchase order; "due" counts approved invoices not yet paid. */
export function bookFigures(data: PostingData, pending: Pending, companyId: string, today: string, runs: readonly Pick<PaymentRun, "companyId" | "status">[] = []): BookFigures {
  const weekEnd = addDays(today, 7);
  const unpaid = data.invoices.filter((i) => i.status === "approved" && data.pos.find((p) => p.id === i.poId)?.companyId === companyId);
  const at = data.journals.filter((j) => j.companyId === companyId).map((j) => j.at).sort();
  return {
    companyId,
    pending: pending.drafts.filter((d) => d.companyId === companyId).length,
    lastPostedAt: at[at.length - 1],
    dueThisWeek: unpaid.filter((i) => i.dueDate >= today && i.dueDate <= weekEnd).length,
    overdue: unpaid.filter((i) => i.dueDate < today).length,
    runsAwaitingApproval: runs.filter((r) => r.companyId === companyId && r.status === "draft").length,
    openPeriods: data.periods.filter((p) => p.companyId === companyId && p.status === "open").length,
  };
}

const BOOKS = ["co-sg", "co-in"] as const;

export function MoneyOverview() {
  const { user, can } = useSession();
  const { company } = useMasters();
  const data = usePostingData();
  const post = usePostNewEvents();
  const runs = runHooks.useList({ pageSize: 10_000 });
  const [run, setRun] = useState<PostRun>();
  const pending = useMemo(() => (data.data ? pendingPostings(data.data) : undefined), [data.data]);
  const today = localToday();
  const exceptions: PostingException[] = pending
    ? [...pending.exceptions, ...(run?.exceptions ?? []).filter((e) => !pending.exceptions.some((p) => p.sourceType === e.sourceType && p.sourceId === e.sourceId))]
    : [];
  const allowed = can("money.post");

  return (
    <>
      <PageHeader
        eyebrow="Money"
        title="Money overview"
        subtitle="Every money event in the app becomes a journal in its book, once."
        actions={
          <Button
            disabled={!allowed || post.isPending || !pending}
            onClick={() => post.mutate({ user: { id: user.id, name: user.name, role: user.role }, at: new Date().toISOString() }, { onSuccess: setRun })}
          >
            Post new events
          </Button>
        }
      />
      {!allowed && <p className="mt-2 text-sm text-muted-foreground">Only finance or the founder can post.</p>}
      {run && (
        <p role="status" className="mt-2 text-sm">
          Posted {run.posted} new {run.posted === 1 ? "journal" : "journals"}
          {run.exceptions.length > 0 ? `; ${run.exceptions.length} could not post.` : "."}
        </p>
      )}
      {post.isError && <ErrorState message="The events could not be posted." onRetry={() => post.reset()} />}
      <div className="mt-6 flex flex-col gap-6">
        {data.isError ? (
          <ErrorState message="The money data could not be loaded." onRetry={() => void data.refetch()} />
        ) : !data.data || !pending ? null : (
          BOOKS.map((id) => {
            const f = bookFigures(data.data!, pending, id, today, runs.data?.items);
            return (
              <section key={id} aria-label={`${company(id)?.name ?? id} book`} className="flex flex-col gap-2">
                <h2 className="text-lg font-bold">{company(id)?.name ?? id}</h2>
                <KpiStrip>
                  <KpiStripItem label="Waiting to post" value={f.pending} />
                  <KpiStripItem label="Last posted" value={f.lastPostedAt ? new Date(f.lastPostedAt).toLocaleString("en-IN") : "Nothing yet"} />
                  <KpiStripItem label="Payments due this week" value={f.dueThisWeek} />
                  <KpiStripItem label="Overdue invoices" value={f.overdue} warn={f.overdue > 0} />
                  <KpiStripItem label="Runs awaiting approval" value={f.runsAwaitingApproval} />
                  <KpiStripItem label="Open periods" value={f.openPeriods} />
                </KpiStrip>
                {(pending.earlier?.[id] ?? 0) > 0 && (
                  <p className="text-xs text-muted-foreground">
                    {pending.earlier![id]} earlier events before the ledger start (opening history, not posted)
                  </p>
                )}
              </section>
            );
          })
        )}
        {pending && (
          <section aria-label="Exceptions" className="flex flex-col gap-2">
            <h2 className="flex items-center gap-2 text-lg font-bold">
              Exceptions <StatusPill tone={exceptions.length > 0 ? "amber" : "green"}>{exceptions.length}</StatusPill>
            </h2>
            <Exceptions exceptions={exceptions} />
          </section>
        )}
      </div>
    </>
  );
}
