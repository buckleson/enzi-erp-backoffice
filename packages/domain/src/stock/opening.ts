import { parseSkuId } from "../product/style";
import type { Sales4w } from "./levels";
import type { Transfer } from "./transfer";

/** The note an opening-stock request carries. */
export const OPENING_NOTE = "Opening stock";

const colourKey = (skuId: string) => {
  const p = parseSkuId(skuId);
  return p ? `${p.styleCode}|${p.colourCode}` : undefined;
};

/**
 * Pieces to send a new store: each SKU's four-week sales at the reference store x `demandPct` / 100, rounded up to whole pieces.
 * A size that sold 0 gets 1 when its style-colour sold at all; `skuIds` (every known SKU) lets sizes with no sales row at all count too.
 */
export function openingProposal(sales: readonly Sales4w[], demandPct: number, skuIds: readonly string[] = []): { skuId: string; qty: number }[] {
  const qty = new Map<string, number>();
  for (const s of sales) qty.set(s.skuId, (qty.get(s.skuId) ?? 0) + s.units);
  const colours = new Set([...qty.keys()].map(colourKey).filter((k): k is string => k !== undefined));
  for (const id of skuIds) {
    const k = colourKey(id);
    if (k && colours.has(k) && !qty.has(id)) qty.set(id, 0);
  }
  return [...qty.entries()]
    .map(([skuId, units]) => ({ skuId, qty: units > 0 ? Math.ceil((units * demandPct) / 100) : 1 }))
    .sort((a, b) => a.skuId.localeCompare(b.skuId));
}

/** The transfer still open (requested, picked or dispatched) that carries the opening note for this store, if any. */
export const openOpeningTransfer = <T extends Pick<Transfer, "toLocationId" | "status" | "history">>(transfers: readonly T[], storeId: string): T | undefined =>
  transfers.find((t) => t.toLocationId === storeId && ["requested", "picked", "dispatched"].includes(t.status) && t.history.some((h) => h.text === `Note: ${OPENING_NOTE}.`));
