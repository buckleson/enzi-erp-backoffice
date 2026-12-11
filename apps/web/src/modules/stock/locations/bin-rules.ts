import { parseSkuId } from "@enzi/domain/product/style";
import type { Bin } from "@enzi/domain";
import type { BalanceRow } from "@enzi/domain/stock/ledger";

export interface BinUsage {
  pieces: number;
  styleColours: number;
}

/** Pieces and distinct style-colours per bin, from the ledger balances (all states). */
export function binUsage(rows: readonly BalanceRow[]): Map<string, BinUsage> {
  const sets = new Map<string, { pieces: number; sc: Set<string> }>();
  for (const r of rows) {
    if (!r.binId || r.qty <= 0) continue;
    const u = sets.get(r.binId) ?? { pieces: 0, sc: new Set<string>() };
    const p = parseSkuId(r.skuId);
    u.pieces += r.qty;
    u.sc.add(p ? `${p.styleCode}/${p.colourCode}` : r.skuId);
    sets.set(r.binId, u);
  }
  return new Map([...sets].map(([k, u]) => [k, { pieces: u.pieces, styleColours: u.sc.size }]));
}

/** How a bin breaks its storage rules: pieces over the limit, and more than one style-colour where only one is allowed. */
export function binBreach(bin: Pick<Bin, "maxPieces" | "oneStyleColour">, usage: BinUsage | undefined): { over: number; mixed: boolean } {
  const u = usage ?? { pieces: 0, styleColours: 0 };
  return { over: bin.maxPieces ? Math.max(0, u.pieces - bin.maxPieces) : 0, mixed: !!bin.oneStyleColour && u.styleColours > 1 };
}
