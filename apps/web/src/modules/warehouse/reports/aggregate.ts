import type { Bin, Zone } from "@enzi/domain";
import type { Shipment } from "@enzi/domain/sales/shipment";
import { balances, type Movement } from "@enzi/domain/stock/ledger";
import type { Transfer } from "@enzi/domain/stock/transfer";
import { arrivalStatus, missingDocuments, type Arrival } from "@enzi/domain/warehouse/arrival";
import type { Manifest } from "@enzi/domain/warehouse/manifest";
import type { PickShort } from "@enzi/domain/warehouse/pick";
import { putawayQueue } from "@enzi/domain/warehouse/putaway";
import type { TransferBatch } from "@enzi/domain/warehouse/transfer-batch";
import { binBreach, binUsage } from "@/src/modules/stock/locations/bin-rules";
import { dateOf, daysBetween, inRange } from "@/src/modules/selling/reports/aggregate";

export interface OccupancyRow {
  bin: string;
  zone: string;
  pieces: number;
  max: number | "";
  styleColours: number;
  flags: string;
}

/** Every bin with what it holds now and how it breaks its rules. `ledger` is already limited to the place. */
export function binOccupancy(bins: readonly Pick<Bin, "code" | "zone" | "maxPieces" | "oneStyleColour">[], zones: readonly Zone[], ledger: readonly Movement[], locationId: string): OccupancyRow[] {
  const usage = binUsage(balances(ledger, { locationId }));
  return bins.map((b) => {
    const u = usage.get(b.code);
    const x = binBreach(b, u);
    const flags = [x.over > 0 ? `Over the limit by ${x.over}` : "", x.mixed ? "Holds more than one style and colour" : ""].filter(Boolean).join("; ");
    return { bin: b.code, zone: zones.find((z) => z.code === b.zone)?.name ?? b.zone, pieces: u?.pieces ?? 0, max: b.maxPieces ?? "", styleColours: u?.styleColours ?? 0, flags };
  });
}

export interface PickRegisterRow {
  date: string;
  ref: string;
  skuId: string;
  picked: number;
  short: number;
  reason: string;
}

/** Short picks made in the range, newest first, each with the pieces picked of that SKU on the same batch or shipment. */
export function picksRegister(
  shorts: readonly PickShort[],
  batches: readonly Pick<TransferBatch, "id" | "number" | "transferIds">[],
  transfers: readonly Pick<Transfer, "id" | "lines">[],
  shipments: readonly Pick<Shipment, "id" | "number" | "lines">[],
  from: string,
  to: string,
): PickRegisterRow[] {
  return shorts
    .filter((s) => inRange(dateOf(s.at), from, to))
    .map((s) => {
      let ref = s.refId;
      let picked = 0;
      if (s.refType === "transfer-batch") {
        const b = batches.find((x) => x.id === s.refId);
        ref = b?.number ?? ref;
        picked = transfers.filter((t) => b?.transferIds.includes(t.id)).flatMap((t) => t.lines).filter((l) => l.skuId === s.skuId).reduce((n, l) => n + (l.pickedQty ?? 0), 0);
      } else {
        const sh = shipments.find((x) => x.id === s.refId);
        ref = sh?.number ?? ref;
        picked = (sh?.lines ?? []).filter((l) => l.skuId === s.skuId).reduce((n, l) => n + l.qty, 0);
      }
      return { date: dateOf(s.at), ref, skuId: s.skuId, picked, short: s.qty, reason: s.reason, at: s.at };
    })
    .sort((a, b) => b.at.localeCompare(a.at))
    .map(({ at: _at, ...r }) => r);
}

export interface ManifestRow {
  date: string;
  courier: string;
  number: string;
  shipments: number;
  pieces: number;
}

/** Manifests closed in the range, by courier then date. */
export function manifestsByCourier(manifests: readonly Manifest[], shipments: readonly Pick<Shipment, "id" | "lines">[], from: string, to: string): ManifestRow[] {
  return manifests
    .filter((m) => m.status === "closed" && m.closedAt && inRange(dateOf(m.closedAt), from, to))
    .map((m) => ({
      date: dateOf(m.closedAt as string),
      courier: m.courier,
      number: m.number,
      shipments: m.shipmentIds.length,
      pieces: shipments.filter((s) => m.shipmentIds.includes(s.id)).reduce((n, s) => n + s.lines.reduce((q, l) => q + l.qty, 0), 0),
    }))
    .sort((a, b) => a.courier.localeCompare(b.courier) || a.date.localeCompare(b.date) || a.number.localeCompare(b.number));
}

export interface ArrivalRow {
  number: string;
  date: string;
  po: string;
  carrier: string;
  awb: string;
  received: "Yes" | "No";
  missing: string;
}

/** Arrivals that came in during the range, oldest first. */
export function arrivalsRegister(arrivals: readonly Arrival[], receipts: readonly { arrivalId?: string; status: string }[], poNumber: (poId: string) => string, from: string, to: string): ArrivalRow[] {
  return arrivals
    .filter((a) => inRange(dateOf(a.arrivedAt), from, to))
    .sort((a, b) => a.arrivedAt.localeCompare(b.arrivedAt))
    .map((a) => ({
      number: a.number,
      date: dateOf(a.arrivedAt),
      po: poNumber(a.poId),
      carrier: a.carrier,
      awb: a.lrAwbNo,
      received: arrivalStatus(a, receipts) === "received" ? "Yes" : "No",
      missing: missingDocuments(a).join("; "),
    }));
}

export interface BacklogRow {
  skuId: string;
  state: string;
  pieces: number;
  /** Local days since the oldest piece still waiting came in without a bin. */
  ageDays: number;
}

/** Pieces with no bin at the place, with how long the oldest of them has waited (first in, first out). Oldest first. */
export function putawayBacklog(ledger: readonly Movement[], locationId: string, today: string): BacklogRow[] {
  const ordered = [...ledger].sort((a, b) => a.at.localeCompare(b.at) || (a.createdAt ?? "").localeCompare(b.createdAt ?? ""));
  return putawayQueue(ledger, locationId)
    .map((q) => {
      const lots: { day: string; qty: number }[] = [];
      for (const m of ordered) {
        if (m.locationId !== locationId || m.binId || m.skuId !== q.skuId || m.state !== q.state || m.ownerId !== q.ownerId || (m.lotId ?? "") !== (q.lotId ?? "")) continue;
        if (m.qty > 0) lots.push({ day: dateOf(m.at), qty: m.qty });
        else for (let left = -m.qty; left > 0 && lots.length > 0; ) {
          const take = Math.min(left, lots[0].qty);
          lots[0].qty -= take;
          left -= take;
          if (lots[0].qty <= 0) lots.shift();
        }
      }
      return { skuId: q.skuId, state: q.state, pieces: q.qty, ageDays: lots.length > 0 ? Math.max(0, daysBetween(lots[0].day, today)) : 0 };
    })
    .sort((a, b) => b.ageDays - a.ageDays || a.skuId.localeCompare(b.skuId));
}
