"use client";

import { StyleSchema, earlyAccessFrom, skusOf, parseSkuId, type Sku, type Style } from "@enzi/domain/product/style";
import { formatDate } from "@enzi/ui";
import { useMemo } from "react";
import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/stock/styles.json";

export const ALL = { pageSize: 10_000 } as const;

export const styleRepo = createLocalRepository<Style>({
  name: "styles",
  schema: StyleSchema,
  seed: seed as Array<Omit<Style, "createdAt" | "updatedAt">>,
  version: 1,
  idPrefix: "sty",
});

export const stylesHooks = createEntityHooks("styles", styleRepo);

/** Every SKU of every style, derived; nothing is stored per SKU. */
export function useSkus(): { data: Sku[]; isPending: boolean } {
  const { data, isPending } = stylesHooks.useList(ALL);
  const skus = useMemo(() => (data?.items ?? []).flatMap(skusOf), [data]);
  return { data: skus, isPending };
}

/** "Pace Tee · Ember · S" for a SKU id; the id itself when the style, colour or size is unknown. */
export function skuLabel(skuId: string, styles: readonly Style[]): string {
  const sku = styles.flatMap(skusOf).find((s) => s.id === skuId);
  const style = sku && styles.find((s) => s.id === sku.styleId);
  return sku && style && parseSkuId(skuId) ? `${style.name} · ${sku.colour.name} · ${sku.size}` : skuId;
}

/** "Launches 20 Dec 2026 · members from 18 Dec 2026". */
export const fullDate = (iso: string) => `${formatDate(iso)} ${iso.slice(0, 4)}`;
export const launchText = (launchOn: string) => `Launches ${fullDate(launchOn)} · members from ${fullDate(earlyAccessFrom(launchOn))}`;
