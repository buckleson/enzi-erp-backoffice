"use client";

import { canSee } from "@enzi/domain/access";
import { localToday } from "@enzi/domain/dates";
import { Button, DataTable, Field, FilterChips, Input, formatDate } from "@enzi/ui";
import { useSearchParams } from "next/navigation";
import { useMemo, useState, type ComponentProps } from "react";
import { useSession } from "@/src/data/session";
import { AccessDenied } from "@/src/shell/access-denied";
import { PageHeader } from "@/src/shell/page-header";
import { downloadCsv, toCsv, type CsvCell } from "@/src/modules/buying/reports/csv";
import { poHooks } from "@/src/modules/buying/purchase-orders/data";
import { receiptHooks } from "@/src/modules/buying/receipts/data";
import { addDays } from "@/src/modules/selling/reports/aggregate";
import { shipmentHooks } from "@/src/modules/selling/shipments/repo";
import { transferHooks } from "@/src/modules/stock/transfers/data";
import { skuLabel } from "@/src/modules/stock/styles/data";
import { arrivalHooks } from "../arrivals/data";
import { manifestHooks } from "../manifests/data";
import { pickShortHooks } from "../pick-shorts/data";
import { usePutaway } from "../putaway/data";
import { transferBatchHooks } from "../transfer-batches/data";
import { arrivalsRegister, binOccupancy, manifestsByCourier, picksRegister, putawayBacklog } from "./aggregate";

export const REPORTS = [
  { value: "occupancy", label: "Bin occupancy" },
  { value: "picks", label: "Picks register" },
  { value: "manifests", label: "Manifests by courier" },
  { value: "arrivals", label: "Arrivals register" },
  { value: "backlog", label: "Put-away backlog" },
];
const DATED = ["picks", "manifests", "arrivals"];
const ALL = { pageSize: Number.MAX_SAFE_INTEGER };

interface Col {
  header: string;
  numeric?: boolean;
  show?: (v: CsvCell) => string;
}
interface Table {
  title: string;
  note?: string;
  cols: Col[];
  rows: CsvCell[][];
}
const date = (v: CsvCell) => (v === "" ? "" : formatDate(String(v)));

export function WarehouseReportsPage() {
  const { user } = useSession();
  const p = usePutaway();
  const shorts = pickShortHooks.useList(ALL);
  const batches = transferBatchHooks.useList(ALL);
  const transfers = transferHooks.useList(ALL);
  const shipments = shipmentHooks.useList(ALL);
  const manifests = manifestHooks.useList(ALL);
  const arrivals = arrivalHooks.useList(ALL);
  const receipts = receiptHooks.useList(ALL);
  const pos = poHooks.useList(ALL);
  const loading = p.loading || [shorts, batches, transfers, shipments, manifests, arrivals, receipts, pos].some((q) => q.isPending);
  const today = localToday();
  const asked = useSearchParams().get("report");
  const [report, setReport] = useState(REPORTS.some((r) => r.value === asked) ? (asked as string) : "occupancy");
  const [from, setFrom] = useState(addDays(today, -29));
  const [to, setTo] = useState(today);
  const dated = DATED.includes(report);
  const rangeInvalid = dated && from !== "" && to !== "" && to < from;

  const table = useMemo<Table | null>(() => {
    if (rangeInvalid || loading) return null;
    const name = (skuId: string) => skuLabel(skuId, p.styles);
    switch (report) {
      case "picks":
        return {
          title: "Picks register",
          note: "Short picks made in the period. Picked is the pieces of that item picked on the same batch or shipment.",
          cols: [{ header: "Date", show: date }, { header: "Batch or shipment" }, { header: "Item" }, { header: "Picked", numeric: true }, { header: "Short", numeric: true }, { header: "Reason" }],
          rows: picksRegister(shorts.data!.items, batches.data!.items, transfers.data!.items, shipments.data!.items, from, to).map((r) => [r.date, r.ref, name(r.skuId), r.picked, r.short, r.reason]),
        };
      case "manifests":
        return {
          title: "Manifests by courier",
          note: "Manifests closed in the period.",
          cols: [{ header: "Closed", show: date }, { header: "Courier" }, { header: "Manifest" }, { header: "Shipments", numeric: true }, { header: "Pieces", numeric: true }],
          rows: manifestsByCourier(manifests.data!.items, shipments.data!.items, from, to).map((r) => [r.date, r.courier, r.number, r.shipments, r.pieces]),
        };
      case "arrivals":
        return {
          title: "Arrivals register",
          note: "Arrivals in the period.",
          cols: [{ header: "Arrival" }, { header: "Date", show: date }, { header: "Purchase order" }, { header: "Carrier" }, { header: "LR / AWB" }, { header: "Received" }, { header: "Missing documents" }],
          rows: arrivalsRegister(arrivals.data!.items, receipts.data!.items, (id) => pos.data!.items.find((o) => o.id === id)?.number ?? id, from, to).map((r) => [r.number, r.date, r.po, r.carrier, r.awb, r.received, r.missing]),
        };
      case "backlog":
        return {
          title: "Put-away backlog",
          note: `Pieces with no bin${p.place ? ` at ${p.place.name}` : ""}. Age is local days since the oldest of them came in.`,
          cols: [{ header: "Item" }, { header: "State" }, { header: "Pieces", numeric: true }, { header: "Age (days)", numeric: true }],
          rows: p.place ? putawayBacklog(p.ledger, p.place.id, today).map((r) => [name(r.skuId), r.state.replace(/-/g, " "), r.pieces, r.ageDays]) : [],
        };
      default:
        return {
          title: "Bin occupancy",
          note: `Now${p.place ? `, at ${p.place.name}` : ""}.`,
          cols: [{ header: "Bin" }, { header: "Zone" }, { header: "Pieces", numeric: true }, { header: "Max", numeric: true }, { header: "Style-colours", numeric: true }, { header: "Rule breaks" }],
          rows: p.place ? binOccupancy(p.place.bins ?? [], p.place.zones ?? [], p.ledger, p.place.id).map((r) => [r.bin, r.zone, r.pieces, r.max, r.styleColours, r.flags]) : [],
        };
    }
  }, [report, from, to, rangeInvalid, loading, today, p.styles, p.place, p.ledger, shorts.data, batches.data, transfers.data, shipments.data, manifests.data, arrivals.data, receipts.data, pos.data]);

  const columns: ComponentProps<typeof DataTable<CsvCell[]>>["columns"] = (table?.cols ?? []).map((c, i) => ({
    id: `c${i}`,
    header: c.header,
    accessorFn: (r: CsvCell[]) => r[i],
    meta: { numeric: c.numeric },
    cell: ({ getValue }: { getValue: () => unknown }) => {
      const v = getValue() as CsvCell;
      return c.show ? c.show(v) : String(v);
    },
  }));

  const exportCsv = () => {
    if (table) downloadCsv(`warehouse-${report}-${from}-${to}.csv`, toCsv(table.cols.map((c) => c.header), table.rows));
  };

  if (!canSee(user, "warehouse")) return <AccessDenied area="Warehouse" />;

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        eyebrow="Warehouse"
        title="Warehouse reports"
        subtitle="Pick a report and, where it has a period, the dates. Download what you see."
        actions={
          table && table.rows.length > 0 && (
            <Button variant="outline" onClick={exportCsv}>
              Download as CSV
            </Button>
          )
        }
      />
      <FilterChips aria-label="Report" options={REPORTS} value={report} onValueChange={setReport} />
      {dated && (
        <div className="flex flex-wrap items-end gap-4">
          <Field label="From" htmlFor="whrep-from">
            <Input id="whrep-from" type="date" max={to || undefined} value={from} onChange={(e) => setFrom(e.target.value)} className="w-40" />
          </Field>
          <Field label="To" htmlFor="whrep-to" error={rangeInvalid ? "The end date is before the start date." : undefined}>
            <Input id="whrep-to" type="date" min={from || undefined} value={to} onChange={(e) => setTo(e.target.value)} className="w-40" />
          </Field>
        </div>
      )}
      {table ? (
        <section aria-labelledby="whrep-title" className="flex flex-col gap-2">
          <h2 id="whrep-title" className="font-display text-base font-semibold">
            {table.title}
          </h2>
          {table.note && <p className="text-xs text-muted-foreground">{table.note}</p>}
          <DataTable data={table.rows} columns={columns} caption={`${table.rows.length} ${table.rows.length === 1 ? "row" : "rows"}`} emptyText="Nothing in this period." />
        </section>
      ) : null}
    </div>
  );
}
