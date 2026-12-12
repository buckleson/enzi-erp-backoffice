import { onSaleFor, parseSkuId, skusOf, type Sku, type Style } from "../product/style";
import { sellable } from "../stock/ledger";

export const SIMILAR_MAX = 3;

export type SimilarItem = { sku: Sku; style: Style; sellable: number };

/**
 * Up to 3 in-stock SKUs to offer when `skuId` is sold out: same category, gender and size, a different style or colour,
 * sellable at the place, ranked by nearest MRP then style name. `today` (with `member`) hides styles not yet on sale.
 */
export function similarInStock(
  skuId: string,
  styles: readonly Style[],
  ledger: Parameters<typeof sellable>[0],
  locationId: string,
  opts: { channel?: "store" | "online"; ownerId?: string; member?: boolean; today?: string } = {},
): SimilarItem[] {
  const parsed = parseSkuId(skuId);
  const from = parsed && styles.find((s) => s.code === parsed.styleCode);
  if (!parsed || !from) return [];
  const { channel = "online", ownerId, member = false, today } = opts;
  const found: SimilarItem[] = [];
  for (const style of styles) {
    if (style.status !== "active" || style.category !== from.category || style.gender !== from.gender) continue;
    if (today !== undefined && !onSaleFor(style, { member }, today)) continue;
    for (const sku of skusOf(style)) {
      if (sku.id === skuId || sku.size !== parsed.size) continue;
      const qty = sellable(ledger, sku.id, locationId, { channel, ...(ownerId !== undefined ? { ownerId } : {}) });
      if (qty > 0) found.push({ sku, style, sellable: qty });
    }
  }
  const gap = (i: SimilarItem) => Math.abs(i.style.mrp - from.mrp);
  return found
    .sort((a, b) => gap(a) - gap(b) || a.style.name.localeCompare(b.style.name) || a.sku.id.localeCompare(b.sku.id))
    .slice(0, SIMILAR_MAX);
}
