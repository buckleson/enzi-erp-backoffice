"use client";

import { localToday } from "@enzi/domain/dates";
import { OPENING_NOTE, openOpeningTransfer, openingProposal } from "@enzi/domain/stock/opening";
import { storeSales4w } from "@enzi/domain/stock/levels";
import { historyEntry } from "@enzi/domain/procurement/requisition";
import { requestTransfer } from "@enzi/domain/stock/transfer";
import { Button, Card, CardContent, EmptyState, Field, Input, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton, toast } from "@enzi/ui";
import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import { useSession } from "@/src/data/session";
import { useMasters } from "@/src/modules/buying/masters";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";
import { useMovements } from "../ledger/data";
import { skuLabel, stylesHooks, useSkus, ALL as ALL_STYLES } from "../styles/data";
import { transferHooks, transferRepo } from "../transfers/data";
import { ledgerRepo } from "../ledger/data";

const OWNER = "co-in";
let queue: Promise<unknown> = Promise.resolve(); // one request at a time across every open screen

/** Plans a new store's opening stock from a reference store's sales and asks Bhiwandi for it as one transfer. */
export function OpeningStock({ id }: { id: string }) {
  const { user, can } = useSession();
  const m = useMasters();
  const { data: movements, isPending } = useMovements();
  const create = transferHooks.useCreate();
  const { data: styles } = stylesHooks.useList(ALL_STYLES);
  const skus = useSkus();
  const [ref, setRef] = useState("");
  const [pct, setPct] = useState("100");
  const [typed, setTyped] = useState<Record<string, string>>({});
  const [error, setError] = useState("");
  const [created, setDone] = useState<{ id: string; number: string } | null>(null);
  const busy = useRef(false);

  const all = useMemo(() => movements ?? [], [movements]);
  const sales = useMemo(() => storeSales4w(all, localToday()).filter((s) => s.locationId === ref), [all, ref]);
  const pctNum = Number(pct);
  const pctOk = Number.isInteger(pctNum) && pctNum >= 1 && pctNum <= 500;
  const proposal = useMemo(() => (ref && pctOk ? openingProposal(sales, pctNum, skus.data.map((k) => k.id)) : []), [sales, pctNum, pctOk, ref, skus.data]);

  const store = m.location(id);
  const back = { label: store ? store.name : "Locations", href: store ? recordHref("locations", id) : "/stock/locations" };
  if (!can("location.manage")) {
    return (
      <EmptyState
        title="You can view this but not change it."
        description="Only the founder can plan opening stock for a store."
        action={
          <Button asChild variant="outline">
            <Link href="/stock/locations">Back to locations</Link>
          </Button>
        }
      />
    );
  }
  if (m.loading || isPending || skus.isPending) return <Skeleton className="h-64 w-full" aria-busy />;
  if (!store || store.kind !== "store") return <EmptyState title="We could not find this store." />;

  const warehouse = m.locations.find((l) => l.kind === "warehouse" && l.status !== "inactive");
  const hasMovements = all.some((x) => x.locationId === id);
  const others = m.locations.filter((l) => l.kind === "store" && l.id !== id && l.status !== "inactive");
  const qtyOf = (skuId: string, proposed: number) => typed[skuId] ?? String(proposed);
  const lines = proposal.map((p) => ({ skuId: p.skuId, qty: Number(qtyOf(p.skuId, p.qty)) }));
  const total = lines.reduce((s, l) => s + (Number.isInteger(l.qty) && l.qty > 0 ? l.qty : 0), 0);

  const submit = async () => {
    if (busy.current) return;
    if (!warehouse) return setError("There is no warehouse to send from.");
    busy.current = true; // the checks below read the stored data, not the screen's copy
    const run = async () => {
      const stored = (await transferRepo.list({ pageSize: Number.MAX_SAFE_INTEGER })).items;
      if ((await ledgerRepo.list({ pageSize: Number.MAX_SAFE_INTEGER })).items.some((x) => x.locationId === id)) return setError("This store already has stock movements, so it is not new.");
      const open = openOpeningTransfer(stored, id);
      if (open) return setError(`Opening stock was already requested for this store (${open.number}).`);
      if (lines.some((l) => !Number.isInteger(l.qty) || l.qty < 0)) return setError("Use whole numbers for the quantities.");
      const sent = lines.filter((l) => l.qty > 0);
      if (sent.length === 0) return setError("Every quantity is 0. Add pieces to at least one line.");
      const at = new Date().toISOString();
      const built = requestTransfer({ fromLocationId: warehouse.id, toLocationId: id, ownerId: OWNER, lines: sent }, { user, at }, stored.map((t) => t.number), skus.data.map((k) => k.id));
      if (!built.ok) return setError(built.error);
      setError("");
      const row = await create.mutateAsync({ ...built.transfer, history: [...built.transfer.history, historyEntry({ user, at }, `Note: ${OPENING_NOTE}.`)] });
      toast(`${row.number} is requested.`);
      setDone({ id: row.id, number: row.number });
    };
    const turn = queue.then(run, run);
    queue = turn.catch(() => undefined);
    try {
      await turn;
    } finally {
      busy.current = false;
    }
  };
  return (
    <form
      noValidate
      className="flex max-w-3xl flex-col gap-6"
      onSubmit={(e) => {
        e.preventDefault();
        void submit();
      }}
    >
      <PageHeader eyebrow="Stock" title={`Opening stock for ${store.name}`} subtitle="Plan it from a reference store's sales and ask Bhiwandi to send it." back={back} />
      {hasMovements && (
        <p role="status" className="text-sm text-muted-foreground">
          This store already has stock movements, so opening stock cannot be requested.
        </p>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Reference store" htmlFor="op-ref">
          <Select value={ref} onValueChange={(v) => { setRef(v); setTyped({}); }}>
            <SelectTrigger id="op-ref">
              <SelectValue placeholder="Choose a store" />
            </SelectTrigger>
            <SelectContent>
              {others.map((l) => (
                <SelectItem key={l.id} value={l.id}>
                  {l.name}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <Field label="City demand %" htmlFor="op-pct" error={pctOk ? undefined : "Use a whole number from 1 to 500."}>
          <Input id="op-pct" type="number" inputMode="numeric" min={1} max={500} value={pct} onChange={(e) => { setPct(e.target.value); setTyped({}); }} />
        </Field>
      </div>
      <Card>
        <CardContent className="flex flex-col gap-3 pt-4">
          {proposal.length === 0 ? (
            <p className="text-sm text-muted-foreground">{!pctOk ? "Enter a demand % from 1 to 500." : ref ? "This store has no sales to plan from." : "Choose a reference store to see the proposal."}</p>
          ) : (
            <table className="w-full text-sm">
              <caption className="sr-only">Proposed opening stock</caption>
              <thead>
                <tr className="text-left">
                  <th scope="col">Style · Colour · Size</th>
                  <th scope="col">Quantity</th>
                </tr>
              </thead>
              <tbody>
                {proposal.map((p) => {
                  const label = skuLabel(p.skuId, styles?.items ?? []);
                  return (
                    <tr key={p.skuId}>
                      <td>{label}</td>
                      <td>
                        <Input aria-label={`Quantity for ${label}`} className="w-24" type="number" inputMode="numeric" min={0} value={qtyOf(p.skuId, p.qty)} onChange={(e) => setTyped({ ...typed, [p.skuId]: e.target.value })} onBlur={() => qtyOf(p.skuId, p.qty) === "" && setTyped({ ...typed, [p.skuId]: "0" })} />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          <p className="text-sm font-medium">Total pieces: {total}</p>
        </CardContent>
      </Card>
      {error && (
        <p role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
      {created && (
        <p role="status" className="text-sm">
          {created.number} is requested.{" "}
          <Link href={recordHref("transfers", created.id)} className="font-medium text-primary-text underline">
            Open {created.number}
          </Link>
        </p>
      )}
      <div>
        <Button type="submit" disabled={create.isPending || created !== null}>
          Request opening stock
        </Button>
      </div>
    </form>
  );
}
