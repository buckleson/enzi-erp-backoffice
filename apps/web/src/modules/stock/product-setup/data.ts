"use client";

import {
  AttributeDefinitionSchema,
  type AttributeDefinition,
} from "@enzi/domain/product/attributes";
import {
  DepartmentSchema,
  DivisionSchema,
  SectionSchema,
  type Department,
  type Division,
  type Section,
} from "@enzi/domain/product/hierarchy";
import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import fieldsSeed from "@/src/data/seed/stock/attribute-fields.json";
import tree from "@/src/data/seed/stock/hierarchy.json";

type Seed<T> = Array<Omit<T, "createdAt" | "updatedAt">>;

export const divisionRepo = createLocalRepository<Division>({
  name: "product-divisions",
  schema: DivisionSchema,
  seed: tree.divisions as Seed<Division>,
  version: 1,
  idPrefix: "div",
});
export const sectionRepo = createLocalRepository<Section>({
  name: "product-sections",
  schema: SectionSchema,
  seed: tree.sections as Seed<Section>,
  version: 1,
  idPrefix: "sec",
});
export const departmentRepo = createLocalRepository<Department>({
  name: "product-departments",
  schema: DepartmentSchema,
  seed: tree.departments as Seed<Department>,
  version: 1,
  idPrefix: "dep",
});
export const fieldRepo = createLocalRepository<AttributeDefinition>({
  name: "attribute-fields",
  schema: AttributeDefinitionSchema,
  seed: fieldsSeed as Seed<AttributeDefinition>,
  version: 1,
  idPrefix: "fld",
});

export const divisionHooks = createEntityHooks("product-divisions", divisionRepo);
export const sectionHooks = createEntityHooks("product-sections", sectionRepo);
export const departmentHooks = createEntityHooks("product-departments", departmentRepo);
export const fieldHooks = createEntityHooks("attribute-fields", fieldRepo);

const ALL = { pageSize: 10_000 } as const;

/** The whole product tree and founder fields, for the screens. */
export function useProductTree() {
  const divisions = divisionHooks.useList(ALL);
  const sections = sectionHooks.useList(ALL);
  const departments = departmentHooks.useList(ALL);
  const fields = fieldHooks.useList(ALL);
  return {
    divisions: divisions.data?.items ?? [],
    sections: sections.data?.items ?? [],
    departments: departments.data?.items ?? [],
    fields: fields.data?.items ?? [],
    isPending: divisions.isPending || sections.isPending || departments.isPending || fields.isPending,
  };
}
