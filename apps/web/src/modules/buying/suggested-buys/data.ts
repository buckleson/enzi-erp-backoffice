"use client";

import { localToday } from "@enzi/domain/dates";
import { ReorderLevelSchema, suggestBuys, type ReorderLevel } from "@enzi/domain/procurement/suggested-buy";
import { useMemo } from "react";
import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/buying/reorder-levels.json";
import { orderHooks } from "@/src/modules/selling/orders/data";
import { OWNER_ID } from "@/src/modules/stock/levels/data";
import { useMovements } from "@/src/modules/stock/ledger/data";
import { useMasters } from "../masters";
import { poHooks } from "../purchase-orders/data";
import { priceListHooks } from "../price-lists/data";

const ALL = { pageSize: 10_000 } as const;

export const reorderLevelRepo = createLocalRepository<ReorderLevel>({
  name: "buying-reorder-levels",
  schema: ReorderLevelSchema,
  seed: seed as never,
  version: 1,
  idPrefix: "rl",
});
export const reorderLevelHooks = createEntityHooks("buying-reorder-levels", reorderLevelRepo);

/** Reorder levels apply to the Bhiwandi warehouse only, so one company owns the stock at every place that has one. */
export const ownerOf = (_locationId: string) => OWNER_ID;
export const companyOf = ownerOf;

/** The lines to buy now, computed from levels, stock, open orders to suppliers, waiting web orders and price lists. */
export function useSuggestedBuys() {
  const masters = useMasters();
  const levels = reorderLevelHooks.useList(ALL);
  const movements = useMovements();
  const pos = poHooks.useList(ALL);
  const orders = orderHooks.useList(ALL);
  const priceLists = priceListHooks.useList(ALL);
  const isPending = masters.loading || [levels, movements, pos, orders, priceLists].some((q) => q.isPending);
  const lines = useMemo(() => {
    if (isPending) return [];
    return suggestBuys({
      levels: levels.data?.items ?? [],
      materials: masters.materials,
      suppliers: masters.suppliers,
      ledger: movements.data ?? [],
      pos: pos.data?.items ?? [],
      orders: orders.data?.items ?? [],
      priceLists: priceLists.data?.items ?? [],
      today: localToday(),
      ownerOf,
    });
  }, [isPending, levels.data, masters.materials, masters.suppliers, movements.data, pos.data, orders.data, priceLists.data]);
  return { lines, isPending };
}
