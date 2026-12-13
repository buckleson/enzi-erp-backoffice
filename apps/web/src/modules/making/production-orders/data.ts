import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/making/production-orders.json";

import { applyTransition } from "@enzi/domain/procurement/purchase-order";
import type { Ctx, Result } from "@enzi/domain/procurement/requisition";
import {
  ProductionOrderSchema,
  addStageReport,
  recordStageLateReason,
  type DueStage,
  type FabricBy,
  type ProductionOrder,
  type ProductionStatus,
  type StageLateReason,
  type StageReportInput,
} from "@enzi/domain/production/order";
import type { StatusTone } from "@enzi/ui";

import { poRepo } from "../../buying/purchase-orders/data";
import { serial } from "../tech-packs/data";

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

/** Writes one stage report. The order is saved first, then (on the first report) the PO moves to in-production. `poProblem` says why the PO could not move; the report is saved either way. */
export function reportStage(orderId: string, input: StageReportInput, ctx: Ctx, today: string): Promise<Result<ProductionOrder> & { poProblem?: string }> {
  return serial(async () => {
    const order = await productionOrderRepo.get(orderId);
    if (!order) return { ok: false as const, error: "That production order is no longer there." };
    const po = await poRepo.get(order.poId);
    const line = po?.lines.find((l) => l.id === order.poLineId);
    const r = addStageReport(order, input, ctx, today, (line?.tolerancePct ?? 0) / 100);
    if (!r.ok) return r;
    const { movePoToInProduction, ...patch } = r.patch;
    const saved = await productionOrderRepo.update(order.id, patch);
    let poProblem: string | undefined;
    if (movePoToInProduction && po && po.status !== "in-production") {
      try {
        const next = applyTransition(po, "in-production", ctx.user, ctx.at, `Production ${order.number} started: first stage report.`);
        await poRepo.update(po.id, { status: next.status, history: next.history });
      } catch (e) {
        poProblem = `${po.number} could not be moved to in-production${e instanceof Error ? ` (${e.message})` : ""}.`;
      }
    }
    return { ok: true as const, patch: saved, poProblem };
  });
}

/** Saves the reason a stage (or ex-factory) is late. */
export function lateReason(
  orderId: string,
  stage: DueStage,
  input: { reason: StageLateReason["reason"]; note?: string },
  ctx: Ctx,
  today: string,
): Promise<Result<ProductionOrder>> {
  return serial(async () => {
    const order = await productionOrderRepo.get(orderId);
    if (!order) return { ok: false as const, error: "That production order is no longer there." };
    const r = recordStageLateReason(order, stage, input, ctx, today);
    return r.ok ? { ok: true as const, patch: await productionOrderRepo.update(order.id, r.patch) } : r;
  });
}

export const FABRIC_LABELS: Record<FabricBy, string> = { enzi: "ENZI supplies the fabric", factory: "The factory buys the fabric", mixed: "Mixed" };
