import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/making/tech-packs.json";

import { TechPackSchema, type TechPack, type TechPackStatus } from "@enzi/domain/production/tech-pack";
import type { StatusTone } from "@enzi/ui";

export const techPackRepo = createLocalRepository({
  name: "tech-packs",
  schema: TechPackSchema,
  seed: seed as unknown as Omit<TechPack, "createdAt" | "updatedAt">[],
  version: 1,
});

export const techPackHooks = createEntityHooks("tech-packs", techPackRepo);

export const PACK_STATUS_LABELS: Record<TechPackStatus, string> = {
  draft: "Draft",
  "in-review": "In review",
  approved: "Approved",
  superseded: "Superseded",
};

export const PACK_STATUS_TONES: Record<TechPackStatus, StatusTone> = {
  draft: "blue",
  "in-review": "amber",
  approved: "green",
  superseded: "neutral",
};

/** "v2" */
export const versionLabel = (t: Pick<TechPack, "version">) => `v${t.version}`;

let tail: Promise<unknown> = Promise.resolve();
/** Runs check-then-write work one at a time, so two clicks cannot both pass the same check. */
export function serial<T>(work: () => Promise<T>): Promise<T> {
  const run = tail.then(work);
  tail = run.catch(() => undefined);
  return run;
}
