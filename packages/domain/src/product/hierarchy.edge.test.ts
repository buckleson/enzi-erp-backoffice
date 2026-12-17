import { describe, expect, it } from "vitest";
import { UOMS } from "../masters";
import {
  DepartmentSchema,
  DivisionSchema,
  ITC_ELIGIBILITY,
  LEVEL_STATUSES,
  SectionSchema,
  activeStylesUnder,
  departmentDefaults,
  isPickable,
  levelPath,
  retireBlocker,
  siblingNameTaken,
  type Department,
  type Division,
  type HierarchyTree,
  type Section,
} from "./hierarchy";
import { STYLE_SIZES, StyleSchema, type Style } from "./style";

const t = "2026-01-01T00:00:00.000Z";
const rec = (id: string) => ({ id, createdAt: t, updatedAt: t });
const div = (id: string, over: Partial<Division> = {}): Division => ({ ...rec(id), name: id, status: "active", ...over });
const sec = (id: string, divisionId: string, over: Partial<Section> = {}): Section => ({
  ...rec(id),
  name: id,
  status: "active",
  divisionId,
  gender: "men",
  ...over,
});
const dep = (id: string, sectionId: string, over: Partial<Department> = {}): Department => ({
  ...rec(id),
  name: id,
  status: "active",
  sectionId,
  category: "tops",
  hsn: "6109",
  itc: "inputs",
  unit: "pcs",
  sizes: ["M"],
  requiredKeys: [],
  ...over,
});

// d1 > s1 > p1, p2 ; d1 > s2 > p3 ; d2 > s3 > p4
const tree: HierarchyTree = {
  divisions: [div("d1", { name: "Apparel" }), div("d2", { name: "Gear" })],
  sections: [
    sec("s1", "d1", { name: "Men" }),
    sec("s2", "d1", { name: "Women", gender: "women" }),
    sec("s3", "d2", { name: "Men" }),
  ],
  departments: [
    dep("p1", "s1", { name: "Tops" }),
    dep("p2", "s1", { name: "Bottoms", category: "bottoms" }),
    dep("p3", "s2", { name: "Tops" }),
    dep("p4", "s3", { name: "Bags", category: "accessories" }),
  ],
};
const retire = <T extends { id: string; status: string }>(rows: T[], id: string): T[] =>
  rows.map((r) => (r.id === id ? { ...r, status: "retired" } : r));

const deptInput = () => {
  const { requiredKeys: _r, ...d } = dep("p9", "s1");
  return d;
};

describe("level schemas: name bounds", () => {
  const ok = (name: string) => DivisionSchema.safeParse({ ...rec("a"), name, status: "active" }).success;
  it("accepts 1 and 60 characters, refuses 0 and 61", () => {
    expect(ok("A")).toBe(true);
    expect(ok("a".repeat(60))).toBe(true);
    expect(ok("a".repeat(61))).toBe(false);
    expect(ok("")).toBe(false);
  });
  it("measures length after trimming", () => {
    const padded = `  ${"a".repeat(60)}  `;
    expect(ok(padded)).toBe(true);
    expect(DivisionSchema.parse({ ...rec("a"), name: padded, status: "active" }).name).toHaveLength(60);
  });
  it("refuses spaces, tabs and newlines only", () => {
    expect(ok(" ")).toBe(false);
    expect(ok("\t\n ")).toBe(false);
  });
  it("applies the same name rule to sections and departments", () => {
    expect(SectionSchema.safeParse({ ...sec("s", "d"), name: "   " }).success).toBe(false);
    expect(SectionSchema.parse({ ...sec("s", "d"), name: " Men " }).name).toBe("Men");
    expect(DepartmentSchema.safeParse({ ...deptInput(), name: "a".repeat(61) }).success).toBe(false);
    expect(DepartmentSchema.parse({ ...deptInput(), name: " Tops " }).name).toBe("Tops");
  });
  it("refuses a missing name and an unknown status", () => {
    expect(DivisionSchema.safeParse({ ...rec("a"), status: "active" }).success).toBe(false);
    expect(DivisionSchema.safeParse({ ...rec("a"), name: "A", status: "archived" }).success).toBe(false);
    expect([...LEVEL_STATUSES]).toEqual(["active", "retired"]);
  });
  it("refuses an empty id and empty parent ids", () => {
    expect(DivisionSchema.safeParse({ ...div("x"), id: "" }).success).toBe(false);
    expect(SectionSchema.safeParse({ ...sec("s", "") }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ ...deptInput(), sectionId: "" }).success).toBe(false);
  });
  it("refuses a section gender outside STYLE_GENDERS", () => {
    expect(SectionSchema.safeParse({ ...sec("s", "d"), gender: "kids" }).success).toBe(false);
    expect(SectionSchema.safeParse({ ...sec("s", "d"), gender: "unisex" }).success).toBe(true);
  });
});

describe("DepartmentSchema fields", () => {
  it("accepts sizes in any order and keeps the given order", () => {
    expect(DepartmentSchema.parse({ ...deptInput(), sizes: ["XXL", "XS", "M"] }).sizes).toEqual(["XXL", "XS", "M"]);
  });
  it("accepts all six sizes and one size", () => {
    expect(DepartmentSchema.safeParse({ ...deptInput(), sizes: [...STYLE_SIZES] }).success).toBe(true);
    expect(DepartmentSchema.safeParse({ ...deptInput(), sizes: ["XS"] }).success).toBe(true);
  });
  it("refuses empty sizes, duplicates anywhere and unknown sizes", () => {
    expect(DepartmentSchema.safeParse({ ...deptInput(), sizes: [] }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ ...deptInput(), sizes: ["S", "M", "L", "S"] }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ ...deptInput(), sizes: ["XXXL"] }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ ...deptInput(), sizes: ["m"] }).success).toBe(false);
  });
  it("names the problem in the messages", () => {
    const empty = DepartmentSchema.safeParse({ ...deptInput(), sizes: [] });
    expect(empty.success ? "" : empty.error.issues[0]?.message).toBe("Pick at least one size");
    const dup = DepartmentSchema.safeParse({ ...deptInput(), sizes: ["S", "S"] });
    expect(dup.success ? "" : dup.error.issues[0]?.message).toBe("Sizes must be different");
  });
  it("takes exactly the three ITC values", () => {
    expect([...ITC_ELIGIBILITY]).toEqual(["inputs", "capital-goods", "ineligible"]);
    for (const itc of ITC_ELIGIBILITY) expect(DepartmentSchema.safeParse({ ...deptInput(), itc }).success).toBe(true);
    expect(DepartmentSchema.safeParse({ ...deptInput(), itc: "capital_goods" }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ ...deptInput(), itc: undefined }).success).toBe(false);
  });
  it("takes every UOM and nothing else as unit", () => {
    for (const unit of UOMS) expect(DepartmentSchema.safeParse({ ...deptInput(), unit }).success).toBe(true);
    expect(DepartmentSchema.safeParse({ ...deptInput(), unit: "dozen" }).success).toBe(false);
  });
  it("refuses an unknown category and an empty HSN", () => {
    expect(DepartmentSchema.safeParse({ ...deptInput(), category: "shoes" }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ ...deptInput(), hsn: "" }).success).toBe(false);
  });
  it("defaults requiredKeys to [] when missing or undefined, keeps given keys", () => {
    expect(DepartmentSchema.parse(deptInput()).requiredKeys).toEqual([]);
    expect(DepartmentSchema.parse({ ...deptInput(), requiredKeys: undefined }).requiredKeys).toEqual([]);
    expect(DepartmentSchema.parse({ ...deptInput(), requiredKeys: ["fabric", "fit"] }).requiredKeys).toEqual(["fabric", "fit"]);
  });
  it("refuses non-string required keys and null", () => {
    expect(DepartmentSchema.safeParse({ ...deptInput(), requiredKeys: [1] }).success).toBe(false);
    expect(DepartmentSchema.safeParse({ ...deptInput(), requiredKeys: null }).success).toBe(false);
  });
});

describe("levelPath: broken links at each level", () => {
  it("resolves every department in a multi-division tree", () => {
    const p = levelPath("p4", tree);
    expect(p?.division.id).toBe("d2");
    expect(p?.section.id).toBe("s3");
    expect(p?.department.id).toBe("p4");
  });
  it("is null for an empty id", () => {
    expect(levelPath("", tree)).toBeNull();
  });
  it("is null when the department is missing", () => {
    expect(levelPath("p1", { ...tree, departments: [] })).toBeNull();
  });
  it("is null when the department points at an unknown section", () => {
    expect(levelPath("px", { ...tree, departments: [...tree.departments, dep("px", "s-gone")] })).toBeNull();
  });
  it("is null when the section points at an unknown division", () => {
    expect(levelPath("p1", { ...tree, divisions: tree.divisions.filter((d) => d.id !== "d1") })).toBeNull();
    expect(levelPath("p4", { ...tree, divisions: tree.divisions.filter((d) => d.id !== "d1") })?.division.id).toBe("d2");
  });
  it("does not treat a section or division id as a department id", () => {
    expect(levelPath("s1", tree)).toBeNull();
    expect(levelPath("d1", tree)).toBeNull();
  });
  it("still resolves a path through retired levels", () => {
    const r = { ...tree, divisions: retire(tree.divisions, "d1"), sections: retire(tree.sections, "s1") };
    expect(levelPath("p1", r)?.division.status).toBe("retired");
  });
});

describe("isPickable: retired at each depth, unknown ids", () => {
  const p1 = { kind: "department", id: "p1" } as const;
  it("is true for active levels of every kind", () => {
    expect(isPickable({ kind: "division", id: "d1" }, tree)).toBe(true);
    expect(isPickable({ kind: "section", id: "s1" }, tree)).toBe(true);
    expect(isPickable(p1, tree)).toBe(true);
  });
  it("is false when the department itself is retired", () => {
    expect(isPickable(p1, { ...tree, departments: retire(tree.departments, "p1") })).toBe(false);
  });
  it("is false when the parent section is retired", () => {
    const r = { ...tree, sections: retire(tree.sections, "s1") };
    expect(isPickable(p1, r)).toBe(false);
    expect(isPickable({ kind: "section", id: "s1" }, r)).toBe(false);
    expect(isPickable({ kind: "department", id: "p3" }, r)).toBe(true);
  });
  it("is false for a section under a retired division", () => {
    const r = { ...tree, divisions: retire(tree.divisions, "d1") };
    expect(isPickable({ kind: "section", id: "s2" }, r)).toBe(false);
    expect(isPickable({ kind: "division", id: "d1" }, r)).toBe(false);
    expect(isPickable({ kind: "department", id: "p4" }, r)).toBe(true);
  });
  it("brought-back department under a retired section stays unpickable", () => {
    const r = { ...tree, sections: retire(tree.sections, "s1") };
    expect(r.departments.find((d) => d.id === "p1")?.status).toBe("active");
    expect(isPickable(p1, r)).toBe(false);
  });
  it("is false for unknown ids of every kind", () => {
    expect(isPickable({ kind: "division", id: "nope" }, tree)).toBe(false);
    expect(isPickable({ kind: "section", id: "nope" }, tree)).toBe(false);
    expect(isPickable({ kind: "department", id: "nope" }, tree)).toBe(false);
    expect(isPickable({ kind: "department", id: "p1" }, { divisions: [], sections: [], departments: [] })).toBe(false);
  });
  it("is false for a known id given with the wrong kind", () => {
    expect(isPickable({ kind: "division", id: "s1" }, tree)).toBe(false);
    expect(isPickable({ kind: "section", id: "p1" }, tree)).toBe(false);
  });
  it("is false for an orphan section or department", () => {
    const orphan = { ...tree, sections: [...tree.sections, sec("so", "d-gone")], departments: [...tree.departments, dep("po", "s-gone")] };
    expect(isPickable({ kind: "section", id: "so" }, orphan)).toBe(false);
    expect(isPickable({ kind: "department", id: "po" }, orphan)).toBe(false);
  });
});

describe("siblingNameTaken edges", () => {
  it("ignores case and spaces on both sides", () => {
    const padded = { ...tree, divisions: [div("dz", { name: "  GEAR  " })] };
    expect(siblingNameTaken("division", "gear", undefined, padded)).toBe(true);
    expect(siblingNameTaken("division", "  aPPAREL ", undefined, tree)).toBe(true);
  });
  it("does not match a different name or a substring", () => {
    expect(siblingNameTaken("division", "Appar", undefined, tree)).toBe(false);
    expect(siblingNameTaken("department", "Top", "s1", tree)).toBe(false);
  });
  it("divisions are all siblings whatever parentId is passed", () => {
    expect(siblingNameTaken("division", "Gear", "anything", tree)).toBe(true);
  });
  it("same section name under another division is allowed", () => {
    expect(siblingNameTaken("section", "Men", "d2", { ...tree, sections: tree.sections.filter((s) => s.id !== "s3") })).toBe(false);
    expect(siblingNameTaken("section", "Women", "d2", tree)).toBe(false);
  });
  it("exceptId skips only that row (rename to same name, case change)", () => {
    expect(siblingNameTaken("department", "TOPS", "s1", tree, "p1")).toBe(false);
    expect(siblingNameTaken("department", "Tops", "s1", tree, "p2")).toBe(true);
    expect(siblingNameTaken("division", "apparel", undefined, tree, "d1")).toBe(false);
    expect(siblingNameTaken("section", "men", "d1", tree, "s1")).toBe(false);
  });
  it("is false with no parent for sections and departments", () => {
    expect(siblingNameTaken("section", "Men", undefined, tree)).toBe(false);
    expect(siblingNameTaken("department", "Tops", undefined, tree)).toBe(false);
  });
  it("is false on an empty tree", () => {
    expect(siblingNameTaken("division", "Apparel", undefined, { divisions: [], sections: [], departments: [] })).toBe(false);
  });
  it("counts retired siblings as taken", () => {
    const r = { ...tree, departments: retire(tree.departments, "p1") };
    expect(siblingNameTaken("department", "Tops", "s1", r)).toBe(true);
  });
});

describe("activeStylesUnder and retireBlocker edges", () => {
  type Ref = Pick<Style, "departmentId" | "status">;
  const a = (departmentId?: string): Ref => ({ departmentId, status: "active" });
  const styles: Ref[] = [a("p1"), a("p1"), a("p2"), a("p3"), a("p4"), { departmentId: "p4", status: "discontinued" }, a(), a("p-unknown")];

  it("counts at each level", () => {
    expect(activeStylesUnder({ kind: "division", id: "d1" }, tree, styles)).toBe(4);
    expect(activeStylesUnder({ kind: "division", id: "d2" }, tree, styles)).toBe(1);
    expect(activeStylesUnder({ kind: "section", id: "s1" }, tree, styles)).toBe(3);
    expect(activeStylesUnder({ kind: "section", id: "s2" }, tree, styles)).toBe(1);
    expect(activeStylesUnder({ kind: "department", id: "p1" }, tree, styles)).toBe(2);
    expect(activeStylesUnder({ kind: "department", id: "p2" }, tree, styles)).toBe(1);
  });
  it("ignores discontinued styles and styles without a department", () => {
    expect(activeStylesUnder({ kind: "department", id: "p4" }, tree, styles)).toBe(1);
    const only = [{ departmentId: "p1", status: "discontinued" as const }, a(), a(undefined)];
    expect(activeStylesUnder({ kind: "division", id: "d1" }, tree, only)).toBe(0);
  });
  it("is 0 for unknown levels, empty styles and an empty tree", () => {
    expect(activeStylesUnder({ kind: "division", id: "nope" }, tree, styles)).toBe(0);
    expect(activeStylesUnder({ kind: "section", id: "nope" }, tree, styles)).toBe(0);
    expect(activeStylesUnder({ kind: "department", id: "p1" }, tree, [])).toBe(0);
    expect(activeStylesUnder({ kind: "division", id: "d1" }, { divisions: [], sections: [], departments: [] }, styles)).toBe(0);
  });
  it("does not match a section or division id stored as a style department", () => {
    expect(activeStylesUnder({ kind: "division", id: "d1" }, tree, [a("d1"), a("s1")])).toBe(0);
  });
  it("counts the only active style two levels down (retire division blocked)", () => {
    const one = [a("p3")];
    expect(activeStylesUnder({ kind: "division", id: "d1" }, tree, one)).toBe(1);
    expect(retireBlocker({ kind: "division", id: "d1" }, tree, one)).toBe("Move or discontinue its 1 active style first.");
  });
  it("still counts styles under already retired children", () => {
    const r = { ...tree, sections: retire(tree.sections, "s1"), departments: retire(tree.departments, "p2") };
    expect(activeStylesUnder({ kind: "division", id: "d1" }, r, styles)).toBe(4);
  });
  it("words singular, plural, and null", () => {
    expect(retireBlocker({ kind: "section", id: "s2" }, tree, styles)).toBe("Move or discontinue its 1 active style first.");
    expect(retireBlocker({ kind: "section", id: "s1" }, tree, styles)).toBe("Move or discontinue its 3 active styles first.");
    expect(retireBlocker({ kind: "division", id: "d1" }, tree, styles)).toBe("Move or discontinue its 4 active styles first.");
    expect(retireBlocker({ kind: "department", id: "p4" }, tree, [{ departmentId: "p4", status: "discontinued" }])).toBeNull();
    expect(retireBlocker({ kind: "division", id: "nope" }, tree, styles)).toBeNull();
  });
});

describe("departmentDefaults edges", () => {
  it("orders a reversed full run XS to XXL", () => {
    const d = dep("p", "s", { sizes: ["XXL", "XL", "L", "M", "S", "XS"] });
    expect(departmentDefaults(d, sec("s", "d")).sizes).toEqual(["XS", "S", "M", "L", "XL", "XXL"]);
  });
  it("keeps a single size and does not mutate the department", () => {
    const d = dep("p", "s", { sizes: ["L", "XS"] });
    expect(departmentDefaults(d, sec("s", "d")).sizes).toEqual(["XS", "L"]);
    expect(d.sizes).toEqual(["L", "XS"]);
    expect(departmentDefaults(dep("p", "s", { sizes: ["XXL"] }), sec("s", "d")).sizes).toEqual(["XXL"]);
  });
  it("copies hsn, category, unit, itc from the department and gender from the section", () => {
    const d = dep("p", "s", { hsn: "4202", category: "accessories", unit: "kg", itc: "capital-goods" });
    expect(departmentDefaults(d, sec("s", "d", { gender: "unisex" }))).toEqual({
      hsn: "4202",
      sizes: ["M"],
      category: "accessories",
      gender: "unisex",
      unit: "kg",
      itc: "capital-goods",
    });
  });
  it("returns exactly the six keys", () => {
    expect(Object.keys(departmentDefaults(dep("p", "s"), sec("s", "d"))).sort()).toEqual(["category", "gender", "hsn", "itc", "sizes", "unit"]);
  });
});

describe("StyleSchema with and without the new fields", () => {
  const old: Style = {
    id: "sty-pace-tee",
    createdAt: t,
    updatedAt: t,
    code: "pace-tee",
    name: "Pace Tee",
    category: "tops",
    gender: "unisex",
    season: "SS27",
    colours: [{ code: "ember", name: "Ember", swatch: "ember" }],
    sizes: ["S"],
    mrp: 2499,
    cost: 820,
    hsn: "6109",
    status: "active",
  };
  it("parses an old row with none of the new fields and adds none", () => {
    const parsed = StyleSchema.parse(old);
    expect(parsed.departmentId).toBeUndefined();
    expect("attributes" in parsed).toBe(false);
    expect("skuAttributes" in parsed).toBe(false);
  });
  it("parses a row with all three fields and keeps them", () => {
    const row = {
      ...old,
      departmentId: "p1",
      attributes: { fabric: "Cotton", gsm: 180 },
      skuAttributes: { "sku-pace-tee-ember-s": { weightGrams: 210, note: "" } },
    };
    expect(StyleSchema.parse(row)).toEqual(row);
  });
  it("accepts empty attribute maps, 0 and negative numbers", () => {
    expect(StyleSchema.safeParse({ ...old, attributes: {}, skuAttributes: {} }).success).toBe(true);
    expect(StyleSchema.safeParse({ ...old, attributes: { gsm: 0, x: -1 } }).success).toBe(true);
    expect(StyleSchema.safeParse({ ...old, skuAttributes: { s: {} } }).success).toBe(true);
  });
  it("refuses an empty departmentId and a non-string one", () => {
    expect(StyleSchema.safeParse({ ...old, departmentId: "" }).success).toBe(false);
    expect(StyleSchema.safeParse({ ...old, departmentId: 5 }).success).toBe(false);
  });
  it("refuses attribute values that are not string or number", () => {
    for (const bad of [true, null, ["a"], { a: 1 }]) {
      expect(StyleSchema.safeParse({ ...old, attributes: { fabric: bad } }).success).toBe(false);
      expect(StyleSchema.safeParse({ ...old, skuAttributes: { s: { w: bad } } }).success).toBe(false);
    }
  });
  it("refuses wrong shapes for the maps", () => {
    expect(StyleSchema.safeParse({ ...old, attributes: ["Cotton"] }).success).toBe(false);
    expect(StyleSchema.safeParse({ ...old, attributes: "Cotton" }).success).toBe(false);
    expect(StyleSchema.safeParse({ ...old, skuAttributes: { s: 210 } }).success).toBe(false);
    expect(StyleSchema.safeParse({ ...old, attributes: null }).success).toBe(false);
  });
  it("keeps the member price rule with the new fields present", () => {
    expect(StyleSchema.safeParse({ ...old, departmentId: "p1", memberPrice: 2499 }).success).toBe(false);
  });
});
