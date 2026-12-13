import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/making/production-orders.json";

import { ProductionOrderSchema, type ProductionOrder, type ProductionStatus } from "@enzi/domain/production/order";
import type { StatusTone } from "@enzi/ui";

export const productionOrderRepo = createLocalRepository({
  name: "production-orders",
  schema: ProductionOrderSchema,
  seed: seed as unknown as Omit<ProductionOrder, "createdAt" | "updatedAt">[],
  version: 1,
});

export const productionOrderHooks = createEntityHooks("production-orders", productionOrderRepo);

export const PRODUCTION_STATUS_LABELS: Record<ProductionStatus, string> = {
  planned: "Planned",
  "in-production": "In production",
  closed: "Closed",
};

export const PRODUCTION_STATUS_TONES: Record<ProductionStatus, StatusTone> = {
  planned: "blue",
  "in-production": "amber",
  closed: "neutral",
};

/** "ember" → "Ember" */
export const colourName = (code: string) => code.charAt(0).toUpperCase() + code.slice(1);
