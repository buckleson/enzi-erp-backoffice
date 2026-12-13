"use client";

import { localToday } from "@enzi/domain/dates";
import type { Inspection } from "@enzi/domain/production/inspection";
import { INSPECTION_KINDS } from "@enzi/domain/production/inspection";
import { Button, DataTable, ErrorState, StatusPill, formatDate } from "@enzi/ui";
import { Plus } from "lucide-react";
import Link from "next/link";
import { useState } from "react";

import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";
import { PageHeader } from "@/src/shell/page-header";

import { useMasters } from "../../buying/masters";
import { ALL_ROWS, poHooks } from "../../buying/purchase-orders/data";
import { FilterSelect, type Columns } from "../../buying/purchase-orders/ui";
import { ALL } from "../../stock/styles/data";
import { productionOrderHooks } from "../production-orders/data";
import { KIND_LABELS, OUTCOME_LABELS, STATUS_LABELS, STATUS_TONES, awaitsReinspection, inspectionHooks } from "./data";

export function InspectionList() {
  const { can } = useSession();
  const m = useMasters();
  const inspections = inspectionHooks.useList(ALL);
  const orders = productionOrderHooks.useList(ALL);
  const pos = poHooks.useList(ALL_ROWS);
  const [kind, setKind] = useState("");
  const [place, setPlace] = useState("");
  const today = localToday();

  const all = inspections.data?.items ?? [];
  const mine = all.filter((i) => (!kind || i.kind === kind) && (!place || i.locationId === place));
  const planned = mine.filter((i) => i.status === "planned").sort((a, b) => a.plannedOn.localeCompare(b.plannedOn) || a.number.localeCompare(b.number));
  const failed = mine.filter((i) => i.status === "failed" && !all.some((x) => x.previousId === i.id)).sort((a, b) => b.plannedOn.localeCompare(a.plannedOn));
  const passed = mine.filter((i) => i.status === "passed").sort((a, b) => b.plannedOn.localeCompare(a.plannedOn));

  const forWhat = (i: Inspection) =>
    (i.productionOrderId ? orders.data?.items.find((o) => o.id === i.productionOrderId)?.number : pos.data?.items.find((p) => p.id === i.poId)?.number) ?? "—";
  const places = [...new Set(all.map((i) => i.locationId))].map((id) => ({ value: id, label: m.location(id)?.name ?? id }));

  const columns: Columns<Inspection> = [
    {
      id: "number",
      header: "Inspection",
      accessorFn: (i) => i.number,
      cell: ({ row: { original: i } }) => (
        <Link href={recordHref("inspections", i.id)} className="font-mono text-[13px] font-semibold text-primary-text underline">
          {i.number}
        </Link>
      ),
    },
    { id: "kind", header: "Kind", accessorFn: (i) => KIND_LABELS[i.kind] },
    { id: "for", header: "For", accessorFn: forWhat },
    { id: "place", header: "Place", accessorFn: (i) => m.location(i.locationId)?.name ?? i.locationId },
    { id: "round", header: "Round", accessorFn: (i) => i.round, meta: { numeric: true } },
    { id: "lot", header: "Lot", accessorFn: (i) => i.lotSize, meta: { numeric: true } },
    {
      id: "on",
      header: "Planned for",
      accessorFn: (i) => i.plannedOn,
      cell: ({ row: { original: i } }) => (
        <span className="flex items-center gap-1.5">
          {formatDate(i.plannedOn)}
          {i.status === "planned" && i.plannedOn < today ? <StatusPill tone="red">Overdue</StatusPill> : null}
          {i.status === "planned" && i.plannedOn === today ? <StatusPill tone="amber">Today</StatusPill> : null}
        </span>
      ),
    },
    {
      id: "status",
      header: "Status",
      accessorFn: (i) => i.status,
      cell: ({ row: { original: i } }) => (
        <span className="flex items-center gap-1.5">
          <StatusPill tone={STATUS_TONES[i.status]}>{STATUS_LABELS[i.status]}</StatusPill>
          {i.status === "failed" && i.outcome ? (
            <span className="text-xs text-muted-foreground">{awaitsReinspection(i, all) ? "Awaiting re-inspection" : OUTCOME_LABELS[i.outcome]}</span>
          ) : null}
        </span>
      ),
    },
  ];

  const group = (title: string, rows: Inspection[], empty: string) => (
    <section key={title} className="flex flex-col gap-2">
      <h2 className="font-display text-base font-semibold">
        {title} <span data-numeric className="font-mono text-sm text-muted-foreground">({rows.length})</span>
      </h2>
      <DataTable caption={title} data={rows} columns={columns} loading={inspections.isPending || orders.isPending || pos.isPending} emptyText={empty} />
    </section>
  );

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Making"
        title={inspections.isSuccess ? `${all.length} ${all.length === 1 ? "inspection" : "inspections"}, ${planned.length} planned` : "Inspections"}
        subtitle="Checks at the mill, in the line, on the finished lot and at the warehouse, and what to do after a fail."
        actions={
          can("inspection.manage") ? (
            <Button asChild>
              <Link href="/making/inspections/new">
                <Plus aria-hidden /> Plan inspection
              </Link>
            </Button>
          ) : undefined
        }
      />
      <div className="flex flex-wrap items-center gap-3">
        <FilterSelect label="Kind" allLabel="All kinds" value={kind} options={INSPECTION_KINDS.map((k) => ({ value: k, label: KIND_LABELS[k] }))} onChange={setKind} />
        <FilterSelect label="Place" allLabel="All places" value={place} options={places} onChange={setPlace} />
      </div>
      {inspections.isError ? (
        <ErrorState message="The inspections could not be loaded." onRetry={() => void inspections.refetch()} />
      ) : (
        <>
          {group("Planned", planned, "Nothing is planned.")}
          {group("Failed", failed, "No failed inspection.")}
          {group("Passed", passed, "No passed inspection yet.")}
        </>
      )}
    </div>
  );
}
