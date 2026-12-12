"use client";

import { PromotionSchema, type Promotion } from "@enzi/domain/sales/promotion";
import { z } from "zod";
import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/selling/promotions.json";

export const ALL = { pageSize: 10_000 } as const;
export type PromotionRow = Promotion & { createdAt: string; updatedAt: string };

export const promotionRepo = createLocalRepository<PromotionRow>({
  name: "promotions",
  schema: PromotionSchema.and(z.object({ createdAt: z.string(), updatedAt: z.string() })),
  seed: seed as Array<Omit<PromotionRow, "createdAt" | "updatedAt">>,
  version: 1,
});

export const promotionHooks = createEntityHooks("promotions", promotionRepo);

export type PromotionStatus = "scheduled" | "live" | "ended";
/** Dates are local YYYY-MM-DD, both ends included. */
export const promotionStatus = (p: Pick<Promotion, "startsOn" | "endsOn">, today: string): PromotionStatus =>
  today < p.startsOn ? "scheduled" : today > p.endsOn ? "ended" : "live";

/** What the promotion gives, in a sentence; `styleName` turns a style code into its name. */
export function describePromotion(p: Promotion, styleName: (code: string) => string = (c) => c): string {
  const scope = p.styleCodes.length > 0 ? ` on ${p.styleCodes.map(styleName).join(", ")}` : "";
  switch (p.kind) {
    case "code":
      return `${p.pct}% off with code ${p.code}${scope}`;
    case "buy-x-get-y":
      return `Buy ${p.buyQty} get ${p.getQty} ${p.pct === 100 ? "free" : `at ${p.pct}% off`}${p.styleCodes.length > 0 ? scope : " on anything"}`;
    case "price-drop":
      return `${p.pct}% off${p.styleCodes.length > 0 ? scope : " everything"}`;
    case "member":
      return `${p.pct}% off for members${p.birthday ? " in their birthday month" : ""}${scope}`;
  }
}
