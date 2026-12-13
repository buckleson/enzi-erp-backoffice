"use client";

import type { Inspection } from "@enzi/domain/production/inspection";
import { Button, DataTable, formatDate } from "@enzi/ui";
import Link from "next/link";

import { useSession } from "@/src/data/session";
import { recordHref } from "@/src/shell/links";

import type { Columns } from "../../buying/purchase-orders/ui";
import { ALL } from "../../stock/styles/data";
import { KIND_LABELS, STATUS_LABELS, inspectionHooks } from "./data";

/** The inspections of one production order, newest first, with a link to plan another. Read-only. */
export function InspectionsForOrder({ orderId }: { orderId: string }) {
  const { can } = useSession();
  const all = inspectionHooks.useList(ALL).data?.items ?? [];
  const mine = all.filter((i) => i.productionOrderId === orderId).sort((a, b) => b.plannedOn.localeCompare(a.plannedOn) || b.number.localeCompare(a.number));
  const columns: Columns<Inspection> = [
    {
      id: "number",
      header: "Inspection",
      accessorFn: (i) => i.number,
      cell: ({ row: { original: i } }) => (
        <Link href={recordHref("inspections", i.id)} className="font-mono text-primary-text underline">
          {i.number}
        </Link>
      ),
    },
    { id: "kind", header: "Kind", accessorFn: (i) => KIND_LABELS[i.kind] },
    { id: "round", header: "Round", accessorFn: (i) => i.round, meta: { numeric: true } },
    { id: "status", header: "Status", accessorFn: (i) => STATUS_LABELS[i.status] },
    { id: "on", header: "Date", accessorFn: (i) => i.plannedOn, cell: ({ row }) => formatDate(row.original.plannedOn) },
  ];
  return (
    <section className="flex flex-col gap-2" aria-label="Inspections">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-base font-semibold">Inspections</h2>
        {can("inspection.manage") ? (
          <Button asChild size="sm" variant="outline">
            <Link href={`/making/inspections/new?prd=${orderId}`}>Plan inspection</Link>
          </Button>
        ) : null}
      </div>
      {mine.length === 0 ? <p className="text-sm text-muted-foreground">No inspections have been planned for this order yet.</p> : <DataTable caption="Inspections of this order" data={mine} columns={columns} />}
    </section>
  );
}
