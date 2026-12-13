import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/making/inspections.json";

import { InspectionSchema, type Inspection } from "@enzi/domain/production/inspection";
import type { StatusTone } from "@enzi/ui";

export const inspectionRepo = createLocalRepository({
  name: "inspections",
  schema: InspectionSchema,
  seed: seed as unknown as Omit<Inspection, "createdAt" | "updatedAt">[],
  version: 1,
});

export const inspectionHooks = createEntityHooks("inspections", inspectionRepo);

export const KIND_LABELS: Record<Inspection["kind"], string> = {
  mill: "Mill",
  incoming: "Incoming",
  inline: "In-line",
  final: "Final",
  warehouse: "Warehouse",
};

export const STATUS_LABELS: Record<Inspection["status"], string> = { planned: "Planned", passed: "Passed", failed: "Failed" };
export const STATUS_TONES: Record<Inspection["status"], StatusTone> = { planned: "blue", passed: "green", failed: "red" };
export const OUTCOME_LABELS: Record<NonNullable<Inspection["outcome"]>, string> = { rework: "Sent to rework", "send-back": "Sent back to the supplier" };
export const CLASS_LABELS = { minor: "Minor", major: "Major", critical: "Critical" } as const;

/** A failed inspection sent to rework with no later round yet. */
export const awaitsReinspection = (i: Inspection, all: readonly Inspection[]) =>
  i.status === "failed" && i.outcome === "rework" && !all.some((x) => x.previousId === i.id);
