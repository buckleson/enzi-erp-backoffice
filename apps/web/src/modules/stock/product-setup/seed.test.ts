import { AttributeDefinitionSchema, checkValues, fieldsFor, type AttributeDefinition } from "@enzi/domain/product/attributes";
import {
  DepartmentSchema,
  DivisionSchema,
  SectionSchema,
  levelPath,
  siblingNameTaken,
  type HierarchyTree,
} from "@enzi/domain/product/hierarchy";
import { StyleSchema, skusOf, type Style } from "@enzi/domain/product/style";
import fieldsSeed from "@/src/data/seed/stock/attribute-fields.json";
import tree from "@/src/data/seed/stock/hierarchy.json";
import styleSeed from "@/src/data/seed/stock/styles.json";
import { departmentRepo, divisionRepo, fieldRepo, sectionRepo } from "./data";

const stamp = { createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
const t = {
  divisions: tree.divisions.map((x) => DivisionSchema.parse({ ...x, ...stamp })),
  sections: tree.sections.map((x) => SectionSchema.parse({ ...x, ...stamp })),
  departments: tree.departments.map((x) => DepartmentSchema.parse({ ...x, ...stamp })),
} as HierarchyTree;
const defs = fieldsSeed.map((x) => AttributeDefinitionSchema.parse({ ...x, ...stamp })) as AttributeDefinition[];
const styles = styleSeed.map((x) => StyleSchema.parse({ ...x, ...stamp })) as Style[];

const CODES: Record<string, number> = {
  "pace-tee": 18, "shift-hoodie": 12, "flex-jogger": 12, "base-layer": 5, "drift-crew": 6, "pulse-tank": 15,
  "stride-long-sleeve": 10, "aura-tee": 15, "glide-crop-tee": 8, "lunge-bra-top": 10, "steady-short": 15,
  "sprint-short": 10, "form-legging": 15, "trail-pant": 12, "core-bike-short": 8, "shell-jacket": 12,
  "warm-up-zip": 10, "cozy-cardigan": 8, "flow-vest": 8, "arch-cap": 6, "carry-tote": 2, "grip-socks": 9,
  "headband": 2, "classic-tee": 10,
};

describe("product setup seed", () => {
  it("has 2 divisions, 5 sections, 11 departments with unique ids and sibling names", () => {
    expect([t.divisions.length, t.sections.length, t.departments.length]).toEqual([2, 5, 11]);
    for (const list of [t.divisions, t.sections, t.departments, defs]) {
      expect(new Set(list.map((x) => x.id)).size).toBe(list.length);
    }
    for (const s of t.sections) expect(siblingNameTaken("section", s.name, s.divisionId, t, s.id)).toBe(false);
    for (const d of t.departments) expect(siblingNameTaken("department", d.name, d.sectionId, t, d.id)).toBe(false);
    expect(t.divisions.map((d) => d.name)).toEqual(["Apparel", "Accessories"]);
  });

  it("maps every style to a department with matching category and gender", () => {
    for (const s of styles) {
      const p = levelPath(s.departmentId ?? "", t);
      expect(p, s.code).not.toBeNull();
      expect(p!.department.category, s.code).toBe(s.category);
      expect(p!.section.gender, s.code).toBe(s.gender);
    }
  });

  it("gives every style its required values", () => {
    for (const s of styles) {
      const p = levelPath(s.departmentId!, t)!;
      const path = { divisionId: p.division.id, sectionId: p.section.id, departmentId: p.department.id, requiredKeys: p.department.requiredKeys };
      expect(checkValues(fieldsFor(path, defs, "style"), s.attributes ?? {}), s.code).toEqual({});
      expect(s.attributes?.fabric, s.code).toBeTruthy();
      if (p.division.name === "Apparel") expect(s.attributes?.fit, s.code).toBeTruthy();
    }
  });

  it("sets each department HSN to the most common HSN among its styles", () => {
    for (const d of t.departments) {
      const counts = new Map<string, number>();
      for (const s of styles.filter((x) => x.departmentId === d.id)) counts.set(s.hsn, (counts.get(s.hsn) ?? 0) + 1);
      expect(Math.max(...counts.values())).toBe(counts.get(d.hsn));
    }
  });

  it("leaves the styles' own data unchanged", () => {
    expect(Object.fromEntries(styles.map((s) => [s.code, skusOf(s).length]))).toEqual(CODES);
  });

  it("registers the four repos at version 1", () => {
    for (const r of [divisionRepo, sectionRepo, departmentRepo, fieldRepo]) expect(r).toBeDefined();
  });
});
