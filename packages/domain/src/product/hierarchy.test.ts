import { describe, expect, it } from "vitest";
import {
  DepartmentSchema,
  DivisionSchema,
  activeStylesUnder,
  departmentDefaults,
  isPickable,
  levelPath,
  retireBlocker,
  siblingNameTaken,
  type HierarchyTree,
} from "./hierarchy";
import { StyleFieldsSchema } from "./style";

const t = "2026-01-01T00:00:00.000Z";
const rec = (id: string) => ({ id, createdAt: t, updatedAt: t });
const tree: HierarchyTree = {
  divisions: [{ ...rec("d1"), name: "Apparel", status: "active" }],
  sections: [
    { ...rec("s1"), name: "Men", status: "active", divisionId: "d1", gender: "men" },
    { ...rec("s2"), name: "Women", status: "active", divisionId: "d1", gender: "women" },
  ],
  departments: [
    { ...rec("p1"), name: "Tops", status: "active", sectionId: "s1", category: "tops", hsn: "6109", itc: "inputs", unit: "pcs", sizes: ["XL", "S"], requiredKeys: [] },
    { ...rec("p2"), name: "Tops", status: "active", sectionId: "s2", category: "tops", hsn: "6109", itc: "inputs", unit: "pcs", sizes: ["M"], requiredKeys: [] },
  ],
};
const empty: HierarchyTree = { divisions: [], sections: [], departments: [] };

describe("schemas", () => {
  it("trims names and refuses blank ones", () => {
    expect(DivisionSchema.parse({ ...rec("a"), name: "  Apparel ", status: "active" }).name).toBe("Apparel");
    expect(DivisionSchema.safeParse({ ...rec("a"), name: "   ", status: "active" }).success).toBe(false);
  });
  it("refuses duplicate sizes and defaults requiredKeys", () => {
    const { requiredKeys: _r, ...d } = tree.departments[0]!;
    expect(DepartmentSchema.parse(d).requiredKeys).toEqual([]);
    expect(DepartmentSchema.safeParse({ ...d, sizes: ["S", "S"] }).success).toBe(false);
  });
  it("keeps the new style fields optional", () => {
    const base = StyleFieldsSchema.shape;
    expect(base.departmentId.isOptional()).toBe(true);
    expect(base.attributes.isOptional()).toBe(true);
    expect(base.skuAttributes.isOptional()).toBe(true);
  });
});

describe("levelPath and isPickable", () => {
  it("resolves a path and rejects unknown or orphan ids", () => {
    expect(levelPath("p1", tree)?.section.name).toBe("Men");
    expect(levelPath("zz", tree)).toBeNull();
    expect(levelPath("p1", empty)).toBeNull();
    expect(levelPath("p1", { ...tree, sections: [] })).toBeNull();
  });
  it("is false under a retired grandparent", () => {
    const r = { ...tree, divisions: [{ ...tree.divisions[0]!, status: "retired" as const }] };
    expect(isPickable({ kind: "department", id: "p1" }, r)).toBe(false);
    expect(isPickable({ kind: "department", id: "p1" }, tree)).toBe(true);
  });
});

describe("siblingNameTaken", () => {
  it("looks at siblings only, ignoring case and spaces", () => {
    expect(siblingNameTaken("department", " tops ", "s1", tree)).toBe(true);
    expect(siblingNameTaken("department", "Tops", "s1", tree, "p1")).toBe(false);
    expect(siblingNameTaken("department", "Tops", "s3", tree)).toBe(false);
    expect(siblingNameTaken("section", "men", "d1", tree)).toBe(true);
  });
});

describe("retire rule", () => {
  const styles = [
    { departmentId: "p1", status: "active" as const },
    { departmentId: "p2", status: "active" as const },
    { departmentId: "p1", status: "discontinued" as const },
    { status: "active" as const },
  ];
  it("counts active styles at or below the level", () => {
    expect(activeStylesUnder({ kind: "division", id: "d1" }, tree, styles)).toBe(2);
    expect(activeStylesUnder({ kind: "section", id: "s1" }, tree, styles)).toBe(1);
    expect(activeStylesUnder({ kind: "department", id: "p1" }, tree, styles)).toBe(1);
  });
  it("words the blocker or returns null", () => {
    expect(retireBlocker({ kind: "division", id: "d1" }, tree, styles)).toBe("Move or discontinue its 2 active styles first.");
    expect(retireBlocker({ kind: "department", id: "p1" }, tree, styles)).toBe("Move or discontinue its 1 active style first.");
    expect(retireBlocker({ kind: "division", id: "d1" }, tree, [])).toBeNull();
  });
});

describe("departmentDefaults", () => {
  it("orders sizes XS to XXL and takes gender from the section", () => {
    const d = departmentDefaults(tree.departments[0]!, tree.sections[0]!);
    expect(d).toEqual({ hsn: "6109", sizes: ["S", "XL"], category: "tops", gender: "men", unit: "pcs", itc: "inputs" });
  });
});
