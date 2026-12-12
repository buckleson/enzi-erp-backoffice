"use client";

import { Button, EmptyState, Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, formatDateTime } from "@enzi/ui";
import Link from "next/link";
import { useState } from "react";

import { useAudit } from "@/src/data/audit";
import type { AuditChange } from "@/src/data/local-store";
import { useSession } from "@/src/data/session";
import { useUsers } from "@/src/data/users";
import { PageHeader } from "@/src/shell/page-header";

const PAGE_SIZE = 25;
const SHORT = 40;
const ALL = "all";

const compact = (v: unknown) => (v === undefined ? "nothing" : typeof v === "string" ? v : JSON.stringify(v));

/** One changed field: "field: before → after", each long value cut short until "Show all" is pressed. */
function Change({ c }: { c: AuditChange }) {
  const [all, setAll] = useState(false);
  const [before, after] = [compact(c.before), compact(c.after)];
  const long = before.length > SHORT || after.length > SHORT;
  const cut = (v: string) => (all || v.length <= SHORT ? v : `${v.slice(0, SHORT)}…`);
  return (
    <li className="break-words">
      <span className="font-medium">{c.field}</span>: {cut(before)} → {cut(after)}
      {long ? (
        <Button variant="ghost" size="sm" className="ml-1 h-auto px-1 py-0" onClick={() => setAll((v) => !v)}>
          {all ? "Show less" : "Show all"}
        </Button>
      ) : null}
    </li>
  );
}

/** Who changed what: the audit trail, newest first. Only people who hold `audit.view` see it. */
export function AuditPage() {
  const { can } = useSession();
  const users = useUsers();
  const [store, setStore] = useState(ALL);
  const [by, setBy] = useState(ALL);
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [page, setPage] = useState(1);
  const allowed = can("audit.view");
  const { data } = useAudit({ store: store === ALL ? undefined : store, by: by === ALL ? undefined : by, from: from || undefined, to: to || undefined, page, pageSize: PAGE_SIZE });

  if (!allowed) {
    return (
      <EmptyState
        title="You cannot open the audit trail."
        description="Only the founder and the auditor can read who changed what."
        action={
          <Button asChild variant="outline">
            <Link href="/settings">Back to settings</Link>
          </Button>
        }
      />
    );
  }

  const name = (id: string) => users.find((u) => u.id === id)?.name ?? (id === "system" ? "System" : id);
  const pages = Math.max(1, Math.ceil((data?.total ?? 0) / PAGE_SIZE));
  const narrow = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setPage(1);
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Settings"
        title="Audit trail"
        subtitle="Who changed what, newest first. Kept in this browser; the last 2,000 changes are kept."
        back={{ label: "Settings", href: "/settings" }}
      />
      <div className="grid gap-4 sm:grid-cols-4">
        <Field label="Record type" htmlFor="audit-store">
          <Select value={store} onValueChange={narrow(setStore)}>
            <SelectTrigger id="audit-store">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>All types</SelectItem>
              {(data?.stores ?? []).map((s) => (
                <SelectItem key={s} value={s}>
                  {s}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="Who" htmlFor="audit-by">
          <Select value={by} onValueChange={narrow(setBy)}>
            <SelectTrigger id="audit-by">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value={ALL}>Everyone</SelectItem>
              {users.map((u) => (
                <SelectItem key={u.id} value={u.id}>
                  {u.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="From" htmlFor="audit-from">
          <Input id="audit-from" type="date" value={from} onChange={(e) => narrow(setFrom)(e.target.value)} />
        </Field>
        <Field label="To" htmlFor="audit-to">
          <Input id="audit-to" type="date" value={to} onChange={(e) => narrow(setTo)(e.target.value)} />
        </Field>
      </div>
      {data && data.total === 0 ? (
        <EmptyState title="No changes recorded." description="Changes made in this browser show up here." />
      ) : (
        <div className="overflow-x-auto rounded-lg bg-card shadow-card">
          <table className="w-full border-collapse text-[13.5px]">
            <caption className="sr-only">Changes, newest first</caption>
            <thead>
              <tr className="bg-muted text-left text-xs font-medium text-muted-foreground">
                <th scope="col" className="px-4 py-2">When</th>
                <th scope="col" className="px-4 py-2">Who</th>
                <th scope="col" className="px-4 py-2">Record</th>
                <th scope="col" className="px-4 py-2">What changed</th>
              </tr>
            </thead>
            <tbody>
              {(data?.items ?? []).map((r) => (
                <tr key={r.id} className="border-t border-border align-top">
                  <td className="whitespace-nowrap px-4 py-2">{formatDateTime(r.at)}</td>
                  <td className="px-4 py-2">{name(r.by)}</td>
                  <td className="px-4 py-2">
                    {r.store} · <span className="font-mono">{r.recordId}</span> · {r.action}
                  </td>
                  <td className="px-4 py-2">
                    <ul className="m-0 flex list-none flex-col gap-1 p-0">
                      {r.changes.map((c) => (
                        <Change key={c.field} c={c} />
                      ))}
                    </ul>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {pages > 1 ? (
        <div className="flex items-center gap-2 text-sm">
          <Button variant="outline" disabled={page <= 1} onClick={() => setPage(page - 1)}>
            Previous
          </Button>
          <span>
            Page {page} of {pages}
          </span>
          <Button variant="outline" disabled={page >= pages} onClick={() => setPage(page + 1)}>
            Next
          </Button>
        </div>
      ) : null}
    </div>
  );
}
