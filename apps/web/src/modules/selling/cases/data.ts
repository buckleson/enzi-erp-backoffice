"use client";

import { CaseSchema, type Case } from "@enzi/domain/sales/case";
import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/selling/cases.json";

export const ALL = { pageSize: 10_000 } as const;

export const caseRepo = createLocalRepository<Case>({
  name: "cases",
  schema: CaseSchema,
  seed: seed as never,
  version: 1,
  idPrefix: "case",
});
export const caseHooks = createEntityHooks("cases", caseRepo);
