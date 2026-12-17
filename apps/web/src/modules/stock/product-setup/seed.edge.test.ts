import {
  AttributeDefinitionSchema,
  STANDARD_ATTRIBUTES,
  checkValues,
  fieldsFor,
  type AttributeDefinition,
  type AttributePath,
} from "@enzi/domain/product/attributes";
import {
  DepartmentSchema,
  DivisionSchema,
  ITC_ELIGIBILITY,
  SectionSchema,
  isPickable,
  levelPath,
  type HierarchyTree,
} from "@enzi/domain/product/hierarchy";
import { STYLE_SIZES, StyleSchema, type Style } from "@enzi/domain/product/style";
import { QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { createElement, type ReactNode } from "react";
import { beforeEach, describe, expect, it } from "vitest";
import { resetAll } from "@/src/data/local-store";
import { makeQueryClient } from "@/src/data/providers";
import fieldsSeed from "@/src/data/seed/stock/attribute-fields.json";
import tree from "@/src/data/seed/stock/hierarchy.json";
import styleSeed from "@/src/data/seed/stock/styles.json";
import { departmentRepo, divisionRepo, fieldRepo, sectionRepo, useProductTree } from "./data";

const stamp = { createdAt: "2026-01-01T00:00:00.000Z", updatedAt: "2026-01-01T00:00:00.000Z" };
const t: HierarchyTree = {
  divisions: tree.divisions.map((x) => DivisionSchema.parse({ ...x, ...stamp })),
  sections: tree.sections.map((x) => SectionSchema.parse({ ...x, ...stamp })),
  departments: tree.departments.map((x) => DepartmentSchema.parse({ ...x, ...stamp })),
};
const defs = fieldsSeed.map((x) => AttributeDefinitionSchema.parse({ ...x, ...stamp })) as AttributeDefinition[];
const styles = styleSeed.map((x) => StyleSchema.parse({ ...x, ...stamp })) as Style[];
const STD_KEYS = new Set(STANDARD_ATTRIBUTES.map((a) => a.key));

const pathOf = (departmentId: string): AttributePath => {
  const p = levelPath(departmentId, t)!;
  return {
    divisionId: p.division.id,
    sectionId: p.section.id,
    departmentId: p.department.id,
    requiredKeys: p.department.requiredKeys,
  };
};
const keys = (departmentId: string, appliesTo: "style" | "sku") =>
  fieldsFor(pathOf(departmentId), defs, appliesTo).map((f) => f.key);

const wrapper = ({ children }: { children: ReactNode }) =>
  createElement(QueryClientProvider, { client: makeQueryClient() }, children);

beforeEach(() => {
  localStorage.clear();
  resetAll();
});

describe("seed tree reachability (AC4, D1)", () => {
  it("every department has a full level path and is pickable", () => {
    for (const d of t.departments) {
      expect(levelPath(d.id, t), d.id).not.toBeNull();
      expect(isPickable({ kind: "department", id: d.id }, t), d.id).toBe(true);
    }
    for (const s of t.sections) expect(isPickable({ kind: "section", id: s.id }, t), s.id).toBe(true);
    for (const d of t.divisions) expect(isPickable({ kind: "division", id: d.id }, t), d.id).toBe(true);
  });

  it("sections follow D1: Apparel > Men, Women, Unisex; Accessories > Unisex, Women", () => {
    const under = (name: string) => {
      const div = t.divisions.find((d) => d.name === name)!;
      return t.sections.filter((s) => s.divisionId === div.id).map((s) => s.name).sort();
    };
    expect(under("Apparel")).toEqual(["Men", "Unisex", "Women"]);
    expect(under("Accessories")).toEqual(["Unisex", "Women"]);
    for (const s of t.sections) expect(s.gender).toBe(s.name.toLowerCase());
  });

  it("the 11 departments are exactly the styles' category x gender pairs, named '<Gender> <category>'", () => {
    const pairs = new Set(styles.map((s) => `${s.gender}|${s.category}`));
    const deps = t.departments.map((d) => {
      const sec = t.sections.find((s) => s.id === d.sectionId)!;
      expect(d.name, d.id).toBe(`${sec.name} ${d.category}`);
      return `${sec.gender}|${d.category}`;
    });
    expect(new Set(deps)).toEqual(pairs);
    expect(deps.length).toBe(pairs.size);
  });

  it("accessories departments sit under Accessories, the rest under Apparel", () => {
    for (const d of t.departments) {
      const p = levelPath(d.id, t)!;
      expect(p.division.name, d.id).toBe(d.category === "accessories" ? "Accessories" : "Apparel");
    }
  });

  it("every department ITC value is a known one (D2)", () => {
    for (const d of t.departments) expect(ITC_ELIGIBILITY as readonly string[]).toContain(d.itc);
  });
});

describe("department sizes", () => {
  it("each department lists only valid XS..XXL sizes, unique", () => {
    for (const d of t.departments) {
      expect(d.sizes.length, d.id).toBeGreaterThan(0);
      expect(new Set(d.sizes).size, d.id).toBe(d.sizes.length);
      for (const z of d.sizes) expect(STYLE_SIZES as readonly string[], d.id).toContain(z);
    }
  });

  it("each department covers every size its styles use", () => {
    for (const s of styles) {
      const d = t.departments.find((x) => x.id === s.departmentId)!;
      for (const z of s.sizes) expect(d.sizes, `${s.code} ${z}`).toContain(z);
    }
  });
});

describe("required keys (D4)", () => {
  it("every requiredKey is a standard catalogue key", () => {
    for (const d of t.departments) for (const k of d.requiredKeys) expect(STD_KEYS.has(k), `${d.id} ${k}`).toBe(true);
  });

  it("apparel requires exactly fabric and fit; accessories exactly fabric", () => {
    for (const d of t.departments) {
      const want = d.category === "accessories" ? ["fabric"] : ["fabric", "fit"];
      expect([...d.requiredKeys].sort(), d.id).toEqual(want);
    }
  });
});

describe("founder fields (D5)", () => {
  it("each field level points at an existing id of the right kind", () => {
    for (const f of defs) {
      if (f.level.kind === "all") continue;
      const list = { division: t.divisions, section: t.sections, department: t.departments }[f.level.kind];
      const lvl = f.level;
      expect(list.some((x) => x.id === lvl.id), f.key).toBe(true);
      expect(isPickable(lvl, t), f.key).toBe(true);
    }
  });

  it("raw seed rows pass AttributeDefinitionSchema and keys do not clash with the catalogue", () => {
    for (const raw of fieldsSeed) {
      expect(AttributeDefinitionSchema.safeParse({ ...raw, ...stamp }).success, raw.key).toBe(true);
      expect(STD_KEYS.has(raw.key), raw.key).toBe(false);
    }
    expect(new Set(defs.map((d) => d.key)).size).toBe(defs.length);
  });

  it("Sustainability: pick Recycled/Organic/None, division Apparel, style, optional, active", () => {
    const f = defs.find((d) => d.label === "Sustainability")!;
    expect(f).toBeDefined();
    expect(f.type).toBe("pick");
    expect(f.options).toEqual(["Recycled", "Organic", "None"]);
    expect(f.level).toEqual({ kind: "division", id: t.divisions.find((d) => d.name === "Apparel")!.id });
    expect([f.appliesTo, f.required, f.status]).toEqual(["style", false, "active"]);
  });

  it("Inseam in cm: number, department Women bottoms, each SKU, optional, active", () => {
    const f = defs.find((d) => d.label === "Inseam in cm")!;
    expect(f).toBeDefined();
    const wb = t.departments.find((d) => d.name === "Women bottoms")!;
    expect(f.type).toBe("number");
    expect(f.options).toBeUndefined();
    expect(f.level).toEqual({ kind: "department", id: wb.id });
    expect([f.appliesTo, f.required, f.status]).toEqual(["sku", false, "active"]);
  });

  it("Inseam applies only to Women bottoms SKUs", () => {
    const inseam = defs.find((d) => d.label === "Inseam in cm")!.key;
    const wb = t.departments.find((d) => d.name === "Women bottoms")!.id;
    for (const d of t.departments) {
      expect(keys(d.id, "sku").includes(inseam), d.id).toBe(d.id === wb);
      expect(keys(d.id, "style"), d.id).not.toContain(inseam);
    }
    // Men/Unisex bottoms share the category but not the department
    for (const name of ["Men bottoms", "Unisex bottoms"]) {
      const d = t.departments.find((x) => x.name === name)!;
      expect(keys(d.id, "sku"), name).not.toContain(inseam);
    }
  });

  it("Sustainability applies to every apparel department's styles and no accessories department", () => {
    const sus = defs.find((d) => d.label === "Sustainability")!.key;
    for (const d of t.departments) {
      expect(keys(d.id, "style").includes(sus), d.id).toBe(d.category !== "accessories");
      expect(keys(d.id, "sku"), d.id).not.toContain(sus);
    }
  });
});

describe("seeded style values", () => {
  it("raw rows still parse StyleSchema", () => {
    for (const raw of styleSeed) expect(StyleSchema.safeParse({ ...raw, ...stamp }).success, raw.code).toBe(true);
  });

  it("every value passes checkValues against the full style field list, and no field is required-but-missing", () => {
    for (const s of styles) {
      const fields = fieldsFor(pathOf(s.departmentId!), defs, "style");
      expect(checkValues(fields, s.attributes ?? {}), s.code).toEqual({});
      for (const f of fields.filter((x) => x.required)) {
        const v = s.attributes?.[f.key];
        expect(v !== undefined && String(v).trim() !== "", `${s.code} ${f.key}`).toBe(true);
      }
    }
  });

  it("no attribute key is unknown, and every key applies to the style's department at style level", () => {
    const founder = new Set(defs.map((d) => d.key));
    for (const s of styles) {
      const allowed = new Set(keys(s.departmentId!, "style"));
      for (const k of Object.keys(s.attributes ?? {})) {
        expect(STD_KEYS.has(k) || founder.has(k), `${s.code} ${k}`).toBe(true);
        expect(allowed.has(k), `${s.code} ${k} not a style field here`).toBe(true);
      }
    }
  });

  it("no attribute value is an empty string or a non-finite number", () => {
    for (const s of styles) {
      for (const [k, v] of Object.entries(s.attributes ?? {})) {
        if (typeof v === "string") expect(v.trim(), `${s.code} ${k}`).not.toBe("");
        else expect(Number.isFinite(v), `${s.code} ${k}`).toBe(true);
      }
    }
  });

  it("no style is keyed to a retired or unknown level", () => {
    for (const s of styles) {
      expect(s.departmentId, s.code).toBeTruthy();
      expect(isPickable({ kind: "department", id: s.departmentId! }, t), s.code).toBe(true);
    }
  });

  it("every department has at least one style (D3 HSN is defined)", () => {
    for (const d of t.departments) expect(styles.some((s) => s.departmentId === d.id), d.id).toBe(true);
  });
});

describe("repos (AC1)", () => {
  const cases = [
    ["product-divisions", divisionRepo, tree.divisions],
    ["product-sections", sectionRepo, tree.sections],
    ["product-departments", departmentRepo, tree.departments],
    ["attribute-fields", fieldRepo, fieldsSeed],
  ] as const;

  it.each(cases)("%s hydrates from seed when storage is empty", async (_name, repo, seed) => {
    const page = await repo.list({ pageSize: 10_000 });
    expect(page.total).toBe(seed.length);
    expect(page.items.map((r) => r.id).sort()).toEqual(seed.map((r) => r.id).sort());
    for (const r of page.items) expect(r.createdAt).toBe(stamp.createdAt);
  });

  it.each(cases)("%s persists under enzi:v1:<name>", async (name, repo, seed) => {
    await repo.update(seed[0].id, {});
    expect(localStorage.getItem(`enzi:v1:${name}`)).not.toBeNull();
    expect(Object.keys(localStorage).filter((k) => k.endsWith(`:${name}`))).toEqual([`enzi:v1:${name}`]);
  });

  it("falls back to seed when the stored value is corrupt", async () => {
    localStorage.setItem("enzi:v1:product-departments", "{not json");
    expect((await departmentRepo.list({ pageSize: 10_000 })).total).toBe(11);
    localStorage.setItem("enzi:v1:product-departments", JSON.stringify({ a: 1 }));
    expect((await departmentRepo.list({ pageSize: 10_000 })).total).toBe(11);
  });

  it("reads back what was stored (an empty list stays empty)", async () => {
    localStorage.setItem("enzi:v1:attribute-fields", "[]");
    expect((await fieldRepo.list()).total).toBe(0);
  });

  it("new rows get the stated id prefixes", async () => {
    const div = await divisionRepo.create({ name: "Footwear", status: "active" });
    expect(div.id.startsWith("div-")).toBe(true);
    const sec = await sectionRepo.create({ name: "Men", status: "active", divisionId: div.id, gender: "men" });
    expect(sec.id.startsWith("sec-")).toBe(true);
  });
});

describe("useProductTree (AC1)", () => {
  it("is pending first, then returns the seeded tree and fields", async () => {
    const { result } = renderHook(() => useProductTree(), { wrapper });
    expect(result.current.isPending).toBe(true);
    expect(result.current).toMatchObject({ divisions: [], sections: [], departments: [], fields: [] });
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(Object.keys(result.current).sort()).toEqual(["departments", "divisions", "fields", "isPending", "sections"]);
    expect(result.current.divisions).toHaveLength(2);
    expect(result.current.sections).toHaveLength(5);
    expect(result.current.departments).toHaveLength(11);
    expect(result.current.fields.map((f) => f.key).sort()).toEqual(fieldsSeed.map((f) => f.key).sort());
  });

  it("returns empty lists (not undefined) when stores are empty", async () => {
    for (const n of ["product-divisions", "product-sections", "product-departments", "attribute-fields"]) {
      localStorage.setItem(`enzi:v1:${n}`, "[]");
    }
    const { result } = renderHook(() => useProductTree(), { wrapper });
    await waitFor(() => expect(result.current.isPending).toBe(false));
    expect(result.current).toMatchObject({ divisions: [], sections: [], departments: [], fields: [] });
  });
});
