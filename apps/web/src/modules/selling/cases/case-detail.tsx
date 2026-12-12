"use client";

import { can } from "@enzi/domain/access";
import { localToday } from "@enzi/domain/dates";
import { addNote, type Case, CASE_KIND_LABELS, closeCase, isOverdue } from "@enzi/domain/sales/case";
import { Button, DetailPanel, EmptyState, Field, formatDate, formatDateTime, Skeleton, StatusPill, Textarea, toast } from "@enzi/ui";
import Link from "next/link";
import { useRef, useState } from "react";
import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";
import { customerHooks } from "../customers/data";
import { orderHooks } from "../orders/data";
import { caseHooks, caseRepo } from "./data";

const back = { label: "Selling · Customer cases", href: "/selling/cases" };

export function CaseDetail({ id }: { id: string }) {
  const { user, users } = useSession();
  const { data: c, isLoading } = caseHooks.useOne(id);
  const { data: customer } = customerHooks.useOne(c?.customerId);
  const { data: order } = orderHooks.useOne(c?.orderId);
  const update = caseHooks.useUpdate();
  const working = useRef(false);
  const [note, setNote] = useState("");
  const [resolution, setResolution] = useState("");
  const [error, setError] = useState("");

  if (isLoading) return <Skeleton className="h-64 w-full" aria-busy />;
  if (!c) {
    return (
      <EmptyState
        title="We could not find this case."
        action={
          <Button asChild variant="outline">
            <Link href={back.href}>Back to cases</Link>
          </Button>
        }
      />
    );
  }
  const manage = can(user, "case.manage");
  const overdue = isOverdue(c, localToday());
  const owner = users.find((u) => u.id === c.ownerId)?.name ?? c.ownerId;

  // One change at a time, read from the stored case so a second click or a stale screen cannot repeat it.
  const act = async (run: (latest: Case) => { ok: true; value: object } | { ok: false; error: string }, after: () => void) => {
    if (working.current) return;
    working.current = true;
    try {
      const latest = await caseRepo.get(c.id);
      if (!latest) return setError("We could not find this case.");
      const done = run(latest);
      if (!done.ok) return setError(done.error);
      setError("");
      await update.mutateAsync({ id: c.id, patch: done.value as never });
      after();
    } finally {
      working.current = false;
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Customer case"
        title={c.number}
        subtitle={c.summary}
        back={back}
        actions={
          <span className="flex items-center gap-2">
            <StatusPill tone={c.status === "closed" ? "green" : "blue"}>{c.status === "closed" ? "Closed" : "Open"}</StatusPill>
            {overdue && <StatusPill tone="red">Overdue</StatusPill>}
          </span>
        }
      />
      <div className="grid gap-6 lg:grid-cols-[1fr_20rem]">
        <div className="flex flex-col gap-6">
          <section aria-label="Notes" className="flex flex-col gap-3">
            <h2 className="font-display text-base font-semibold">Notes</h2>
            {c.notes.length === 0 ? (
              <p className="text-sm text-muted-foreground">No notes yet.</p>
            ) : (
              <ol className="flex flex-col gap-2">
                {c.notes.map((n, i) => (
                  <li key={i} className="rounded-md border p-3 text-sm">
                    <p>{n.text}</p>
                    <p className="text-xs text-muted-foreground">
                      {n.by} · {formatDateTime(n.at)}
                    </p>
                  </li>
                ))}
              </ol>
            )}
            {manage && c.status === "open" && (
              <div className="flex flex-col gap-2">
                <Field label="Add a note" htmlFor="case-note">
                  <Textarea id="case-note" value={note} onChange={(e) => { setNote(e.target.value); setError(""); }} />
                </Field>
                <div>
                  <Button variant="outline" onClick={() => void act((latest) => addNote(latest, note, user), () => setNote(""))}>
                    Add note
                  </Button>
                </div>
              </div>
            )}
          </section>
          {c.status === "closed" ? (
            <section aria-label="Resolution" className="flex flex-col gap-1">
              <h2 className="font-display text-base font-semibold">Resolution</h2>
              <p className="text-sm">{c.resolution}</p>
            </section>
          ) : (
            manage && (
              <section aria-label="Close the case" className="flex flex-col gap-2">
                <h2 className="font-display text-base font-semibold">Close the case</h2>
                <Field label="Resolution" htmlFor="case-resolution">
                  <Textarea id="case-resolution" value={resolution} onChange={(e) => { setResolution(e.target.value); setError(""); }} />
                </Field>
                <div>
                  <Button onClick={() => void act((latest) => closeCase(latest, resolution, user), () => toast(`${c.number} is closed.`))}>Close case</Button>
                </div>
              </section>
            )
          )}
          {error && (
            <p role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
        <DetailPanel
          title="Case"
          items={[
            { label: "Customer", value: customer ? <Link href={recordHref("customers", customer.id)} className="text-primary-text underline">{customer.name ?? customer.phone}</Link> : "—" },
            { label: "Order", value: c.orderId ? order ? <Link href={recordHref("orders", order.id)} className="text-primary-text underline">{order.number}</Link> : c.orderId : "None" },
            { label: "Kind", value: CASE_KIND_LABELS[c.kind] },
            { label: "Owner", value: owner },
            { label: "Due", value: formatDate(c.dueDate) },
            { label: "Opened", value: formatDateTime(c.openedAt) },
            ...(c.closedAt ? [{ label: "Closed", value: formatDateTime(c.closedAt) }] : []),
          ]}
        />
      </div>
    </div>
  );
}
