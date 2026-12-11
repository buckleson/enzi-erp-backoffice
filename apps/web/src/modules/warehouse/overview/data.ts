"use client";

import { localToday } from "@enzi/domain/dates";
import { arrivalStatus, missingDocuments, type Arrival } from "@enzi/domain/warehouse/arrival";
import { putawayQueue } from "@enzi/domain/warehouse/putaway";
import type { Manifest } from "@enzi/domain/warehouse/manifest";
import type { Movement } from "@enzi/domain/stock/ledger";
import type { Shipment } from "@enzi/domain/sales/shipment";
import type { Transfer } from "@enzi/domain/stock/transfer";
import type { TransferBatch } from "@enzi/domain/warehouse/transfer-batch";
import type { Bin } from "@enzi/domain";
import { receiptHooks } from "@/src/modules/buying/receipts/data";
import { shipmentHooks } from "@/src/modules/selling/shipments/repo";
import { binBreach, binUsage } from "@/src/modules/stock/locations/bin-rules";
import { transferHooks } from "@/src/modules/stock/transfers/data";
import { arrivalHooks } from "../arrivals/data";
import { manifestHooks } from "../manifests/data";
import { usePutaway } from "../putaway/data";
import { nextDispatch } from "../transfer-batches/batch-form";
import { transferBatchHooks } from "../transfer-batches/data";
import { balances, round3 } from "@enzi/domain/stock/ledger";

const ALL = { pageSize: Number.MAX_SAFE_INTEGER };

export interface OverviewData {
  warehouseId?: string;
  bins: readonly Pick<Bin, "code" | "maxPieces" | "oneStyleColour">[];
  ledger: readonly Movement[];
  arrivals: readonly Pick<Arrival, "id" | "documents">[];
  receipts: readonly { arrivalId?: string; status: string }[];
  transfers: readonly Pick<Transfer, "status">[];
  batches: readonly Pick<TransferBatch, "status">[];
  shipments: readonly Pick<Shipment, "id" | "status">[];
  manifests: readonly Pick<Manifest, "status" | "courier" | "shipmentIds">[];
  today: string;
}

/** The numbers behind the warehouse tiles, from the documents as they are. */
export function overviewNumbers(d: OverviewData) {
  const waiting = d.arrivals.filter((a) => arrivalStatus(a, d.receipts) === "arrived");
  const open = d.manifests.filter((m) => m.status === "open");
  const manifested = new Set(open.flatMap((m) => m.shipmentIds));
  const usage = binUsage(balances(d.ledger, { locationId: d.warehouseId }));
  const byCourier = new Map<string, number>();
  for (const m of open) byCourier.set(m.courier, (byCourier.get(m.courier) ?? 0) + 1);
  return {
    toPutAway: d.warehouseId ? round3(putawayQueue(d.ledger, d.warehouseId).reduce((n, r) => n + r.qty, 0)) : 0,
    transfersToPick: d.transfers.filter((t) => t.status === "requested").length,
    openBatches: d.batches.filter((b) => b.status === "open").length,
    nextDispatch: nextDispatch(d.today),
    onlineToPick: d.shipments.filter((s) => s.status === "pick").length,
    packedNotManifested: d.shipments.filter((s) => s.status === "packed" && !manifested.has(s.id)).length,
    openManifestsByCourier: [...byCourier].map(([courier, count]) => ({ courier, count })),
    binBreaches: d.bins.filter((b) => {
      const x = binBreach(b, usage.get(b.code));
      return x.over > 0 || x.mixed;
    }).length,
    arrivalsWaiting: waiting.length,
    documentsMissing: waiting.reduce((n, a) => n + missingDocuments(a).length, 0),
  };
}

export function useWarehouseOverview() {
  const p = usePutaway();
  const arrivals = arrivalHooks.useList(ALL);
  const receipts = receiptHooks.useList(ALL);
  const transfers = transferHooks.useList(ALL);
  const batches = transferBatchHooks.useList(ALL);
  const shipments = shipmentHooks.useList(ALL);
  const manifests = manifestHooks.useList(ALL);
  const loading = p.loading || [arrivals, receipts, transfers, batches, shipments, manifests].some((q) => q.isPending);
  if (loading) return { loading: true as const };
  return {
    loading: false as const,
    warehouseId: p.place?.id,
    numbers: overviewNumbers({
      warehouseId: p.place?.id,
      bins: p.place?.bins ?? [],
      ledger: p.ledger,
      arrivals: arrivals.data!.items,
      receipts: receipts.data!.items,
      transfers: transfers.data!.items,
      batches: batches.data!.items,
      shipments: shipments.data!.items,
      manifests: manifests.data!.items,
      today: localToday(),
    }),
  };
}
