"use client";

import { formatMinor, toMinor } from "@enzi/domain/finance/money";
import { localToday } from "@enzi/domain/dates";
import { demoSettlementCsv, matchRows, parseSettlementCsv } from "@enzi/domain/finance/settlement";
import { Button, DataTable, ErrorState, Field, StatusPill, Textarea, formatDateTime, toast } from "@enzi/ui";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";

import { useSession } from "@/src/data/session";

import { useActor } from "../../buying/requisitions/ctx";
import { orderHooks } from "../../selling/orders/data";
import { sessionHooks } from "../../selling/till/data";
import { journalHooks } from "../data";
import { importSettlement, postSettlement, rowPosted, settlementHooks, type SettlementRecord } from "./data";

const ALL = { pageSize: 10_000 } as const;
const inr = (rupees: number) => formatMinor(toMinor(rupees, "INR"), "INR");

/** Gateway settlements: load or paste a file, preview the matches, import; unmatched rows stay as exceptions for finance. */
export function Settlements() {
  const { can } = useSession();
  const { ctx } = useActor();
  const qc = useQueryClient();
  const orders = orderHooks.useList(ALL);
  const sessions = sessionHooks.useList(ALL);
  const settlements = settlementHooks.useList(ALL);
  const journals = journalHooks.useList(ALL);
  const [text, setText] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const stored = useMemo(() => settlements.data?.items ?? [], [settlements.data]);
  const settled = useMemo(() => new Set(stored.flatMap((s) => s.rows.filter((r) => r.status === "matched").map((r) => r.ref))), [stored]);
  const preview = useMemo(() => {
    if (text.trim() === "") return undefined;
    const parsed = parseSettlementCsv(text);
    if (!parsed.ok) return parsed;
    return { ok: true as const, rows: matchRows(parsed.rows, { orders: orders.data?.items ?? [], tillSessions: sessions.data?.items ?? [], settledRefs: settled }) };
  }, [text, orders.data, sessions.data, settled]);

  const refresh = () => Promise.all([qc.invalidateQueries({ queryKey: ["money-settlements"] }), qc.invalidateQueries({ queryKey: ["money-journals"] })]);
  const run = async (work: () => Promise<string | undefined>) => {
    setError("");
    setBusy(true);
    try {
      const failure = await work();
      if (failure) setError(failure);
    } finally {
      setBusy(false);
    }
  };
  const doImport = () =>
    run(async () => {
      const res = await importSettlement({ text }, ctx());
      if (!res.ok) return res.error;
      await refresh();
      toast(`${res.settlement.id} imported; ${res.posted} row${res.posted === 1 ? "" : "s"} posted.`);
      setText("");
    });
  const post = (s: SettlementRecord) =>
    run(async () => {
      const res = await postSettlement(s, ctx());
      if (!res.ok) return res.error;
      await refresh();
      toast(`${res.posted} row${res.posted === 1 ? "" : "s"} of ${s.id} posted.`);
    });

  const exceptions = stored.flatMap((s) => s.rows.filter((r) => r.status === "unmatched").map((r) => ({ settlement: s.id, row: r })));
  if (settlements.isError) return <ErrorState message="The settlements could not be loaded." onRetry={() => void settlements.refetch()} />;
  const journalList = journals.data?.items ?? [];
  return (
    <section aria-labelledby="settle-h" className="flex flex-col gap-4">
      <h2 id="settle-h" className="font-display text-lg font-bold">
        Gateway settlements
      </h2>
      {can("money.post") && (
        <div className="flex flex-col gap-3">
          <Field label="Settlement file (CSV)" htmlFor="stl-text" hint="ref,gross,fee,feeGst,net,payoutOn">
            <Textarea id="stl-text" rows={6} value={text} onChange={(e) => setText(e.target.value)} />
          </Field>
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setText(demoSettlementCsv(orders.data?.items ?? [], localToday(), settled))}>
              Load demo settlement file
            </Button>
            <Button loading={busy} disabled={!preview?.ok || preview.rows.length === 0} onClick={() => void doImport()}>
              Import settlement
            </Button>
          </div>
          {preview && !preview.ok && (
            <p role="alert" className="text-sm text-destructive">
              {preview.error}
            </p>
          )}
          {preview?.ok && (
            <p className="text-sm text-muted-foreground">
              {preview.rows.filter((r) => r.status === "matched").length} matched, {preview.rows.filter((r) => r.status === "unmatched").length} unmatched.
            </p>
          )}
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {stored.map((s) => {
        const unposted = s.rows.some((r) => r.status === "matched" && !rowPosted(journalList, r.ref));
        return (
          <div key={s.id} className="flex flex-col gap-2">
            <div className="flex items-center justify-between">
              <h3 className="font-mono font-semibold">
                {s.id} <span className="font-sans text-sm font-normal text-muted-foreground">imported {formatDateTime(s.importedAt)}</span>
              </h3>
              {can("money.post") && unposted && (
                <Button variant="outline" loading={busy} onClick={() => void post(s)}>
                  Post matched rows
                </Button>
              )}
            </div>
            <DataTable
              caption={`Rows of ${s.id}`}
              data={s.rows}
              emptyText="No rows."
              columns={[
                { id: "ref", header: "Ref", accessorFn: (r) => r.ref },
                { id: "gross", header: "Gross", accessorFn: (r) => r.gross, cell: ({ row: { original: r } }) => inr(r.gross), meta: { numeric: true } },
                { id: "fee", header: "Fee + GST", accessorFn: (r) => r.fee + r.feeGst, cell: ({ row: { original: r } }) => inr(r.fee + r.feeGst), meta: { numeric: true } },
                { id: "net", header: "Net", accessorFn: (r) => r.net, cell: ({ row: { original: r } }) => inr(r.net), meta: { numeric: true } },
                {
                  id: "state",
                  header: "State",
                  accessorFn: (r) => (r.status === "unmatched" ? "Unmatched" : rowPosted(journalList, r.ref) ? "Posted" : "Matched"),
                  cell: ({ row: { original: r } }) =>
                    r.status === "unmatched" ? <StatusPill tone="red">Unmatched: {r.reason}</StatusPill> : <StatusPill tone={rowPosted(journalList, r.ref) ? "green" : "amber"}>{rowPosted(journalList, r.ref) ? "Posted" : "Matched, not posted"}</StatusPill>,
                },
              ]}
            />
          </div>
        );
      })}
      {exceptions.length > 0 && (
        <p className="text-sm text-muted-foreground">
          Exceptions for finance: {exceptions.map((e) => `${e.row.ref} (${e.settlement})`).join(", ")}.
        </p>
      )}
    </section>
  );
}
