import { describe, expect, it } from "vitest";
import {
  AttributeDefinitionSchema,
  CORE_STYLE_FIELDS,
  STANDARD_ATTRIBUTES,
  checkValues,
  definitionChangeBlocker,
  fieldsFor,
  keyOf,
  type AttributeDefinition,
} from "./attributes";

const path = { divisionId: "d1", sectionId: "s1", departmentId: "p1", requiredKeys: ["fabric", "fit"] };

function def(over: Partial<AttributeDefinition> = {}): AttributeDefinition {
  return {
    id: "a1",
    createdAt: "2026-01-01",
    updatedAt: "2026-01-01",
    key: "sustainability",
    label: "Sustainability",
    type: "pick",
    options: ["Recycled", "Organic"],
    level: { kind: "all" },
    appliesTo: "style",
    required: false,
    group: "Brand and range",
    status: "active",
    ...over,
  };
}

describe("catalogue", () => {
  it("has 27+ standard fields, 18 core, 40+ total, unique keys, weightGrams per SKU", () => {
    expect(STANDARD_ATTRIBUTES.length).toBeGreaterThanOrEqual(27);
    expect(CORE_STYLE_FIELDS).toHaveLength(18);
    const keys = [...CORE_STYLE_FIELDS, ...STANDARD_ATTRIBUTES.map((a) => a.key)];
    expect(keys.length).toBeGreaterThanOrEqual(40);
    expect(new Set(keys).size).toBe(keys.length);
    expect(STANDARD_ATTRIBUTES.every((a) => a.group.length > 0)).toBe(true);
    expect(STANDARD_ATTRIBUTES.find((a) => a.key === "weightGrams")?.appliesTo).toBe("sku");
    expect(STANDARD_ATTRIBUTES.find((a) => a.key === "fit")?.options).toContain("Compression");
    for (const a of STANDARD_ATTRIBUTES.filter((x) => x.type === "pick")) expect(a.options?.length).toBeGreaterThan(0);
  });
});

describe("AttributeDefinitionSchema and keyOf", () => {
  it("accepts a valid pick definition", () => {
    expect(AttributeDefinitionSchema.safeParse(def()).success).toBe(true);
  });
  it("refuses pick without options, duplicate options, options on other types", () => {
    expect(AttributeDefinitionSchema.safeParse(def({ options: [] })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ options: undefined })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ options: ["Red", " red "] })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ type: "text", options: ["x"] })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ type: "text", options: undefined })).success).toBe(true);
  });
  it("level needs an id unless all", () => {
    expect(AttributeDefinitionSchema.safeParse(def({ level: { kind: "department", id: "" } })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ level: { kind: "division", id: "d1" } })).success).toBe(true);
  });
  it("keyOf slugs and refuses a standard key", () => {
    expect(keyOf("  Inseam in cm ")).toBe("inseam-in-cm");
    expect(() => keyOf("Fabric")).toThrow();
    expect(() => keyOf("fit")).toThrow();
    expect(() => keyOf("  !! ")).toThrow();
    expect(AttributeDefinitionSchema.safeParse(def({ key: "fabric" })).success).toBe(false);
  });
});

describe("fieldsFor", () => {
  it("marks required keys and keeps catalogue order, style vs sku split", () => {
    const f = fieldsFor(path, [], "style");
    expect(f[0]!.key).toBe("brand");
    expect(f.find((x) => x.key === "fabric")!.required).toBe(true);
    expect(f.find((x) => x.key === "brand")!.required).toBe(false);
    expect(f.some((x) => x.key === "weightGrams")).toBe(false);
    expect(fieldsFor(path, [], "sku").map((x) => x.key)).toEqual(["weightGrams"]);
  });
  it("adds active founder fields at all or matching level, sorted by label, after standard", () => {
    const defs = [
      def({ id: "1", key: "zeta", label: "Zeta" }),
      def({ id: "2", key: "alpha", label: "Alpha", level: { kind: "department", id: "p1" } }),
      def({ id: "3", key: "other", label: "Other", level: { kind: "department", id: "p2" } }),
      def({ id: "4", key: "gone", label: "Gone", status: "retired" }),
      def({ id: "5", key: "div", label: "Div", level: { kind: "division", id: "d1" } }),
      def({ id: "6", key: "sec", label: "Sec", level: { kind: "section", id: "s9" } }),
      def({ id: "7", key: "perSku", label: "Per sku", appliesTo: "sku" }),
    ];
    const keys = fieldsFor(path, defs, "style").map((x) => x.key);
    expect(keys.slice(-3)).toEqual(["alpha", "div", "zeta"]);
    expect(keys).not.toContain("other");
    expect(keys).not.toContain("gone");
    expect(keys).not.toContain("sec");
    expect(fieldsFor(path, defs, "sku").map((x) => x.key)).toEqual(["weightGrams", "perSku"]);
  });
});

describe("checkValues", () => {
  const fields = fieldsFor(path, [
    def({ key: "n", label: "Inseam", type: "number", options: undefined }),
    def({ id: "2", key: "d", label: "Drop date", type: "date", options: undefined }),
    def({ id: "3", key: "p", label: "Pick me", required: true }),
  ], "style");
  it("required messages for text and pick, whitespace counts as empty", () => {
    expect(checkValues(fields, { fabric: "  ", p: undefined })).toEqual({
      fabric: "Enter Fabric.",
      fit: "Pick Fit.",
      p: "Pick Pick me.",
    });
  });
  it("numbers: 0 and negatives fine, abc refused", () => {
    const base = { fabric: "x", fit: "Slim", p: "Organic" };
    expect(checkValues(fields, { ...base, n: 0 })).toEqual({});
    expect(checkValues(fields, { ...base, n: -4.5 })).toEqual({});
    expect(checkValues(fields, { ...base, n: "abc" })).toEqual({ n: "Enter a number." });
    expect(checkValues(fields, { ...base, n: Infinity })).toEqual({ n: "Enter a number." });
  });
  it("dates and pick values", () => {
    const base = { fabric: "x", fit: "Slim" };
    expect(checkValues(fields, { ...base, p: "Organic", d: "2027-02-29" })).toEqual({ d: "Use a real date." });
    expect(checkValues(fields, { ...base, p: "Organic", d: "2028-02-29" })).toEqual({});
    expect(checkValues(fields, { ...base, p: "organic" })).toEqual({ p: "Pick one of the listed values." });
    expect(checkValues(fields, { fabric: "x", fit: "slim", p: "Organic" })).toEqual({
      fit: "Pick one of the listed values.",
    });
  });
  it("ignores values for fields that do not apply", () => {
    expect(checkValues([], { elsewhere: "???" })).toEqual({});
    expect(checkValues(fieldsFor(path, [], "style").map((f) => ({ ...f, required: false })), { other: "x" })).toEqual({});
  });
});

describe("definitionChangeBlocker", () => {
  const styles = [{ attributes: { sustainability: "Organic" } }, { skuAttributes: { "a-red-S": { inseam: 30 } } }];
  it("allows label, group, required, added options always", () => {
    const after = def({ label: "Green", group: "Fabric", required: true, options: ["Recycled", "Organic", "None"] });
    expect(definitionChangeBlocker(def(), after, styles)).toBeNull();
  });
  it("freezes type, level, appliesTo once a value exists", () => {
    expect(definitionChangeBlocker(def(), def({ type: "text", options: undefined }), styles)).toMatch(/type/);
    expect(definitionChangeBlocker(def(), def({ level: { kind: "division", id: "d1" } }), styles)).toMatch(/level/i);
    expect(definitionChangeBlocker(def(), def({ appliesTo: "sku" }), styles)).toMatch(/SKU/);
  });
  it("sku-level values count too", () => {
    const b = def({ key: "inseam", type: "number", options: undefined });
    expect(definitionChangeBlocker(b, { ...b, type: "text" }, styles)).not.toBeNull();
  });
  it("allows frozen changes while no value exists", () => {
    expect(definitionChangeBlocker(def(), def({ type: "text", options: undefined, appliesTo: "sku" }), [])).toBeNull();
  });
  it("refuses removing an option in use, allows removing an unused one", () => {
    expect(definitionChangeBlocker(def(), def({ options: ["Recycled"] }), styles)).toMatch(/Organic/);
    expect(definitionChangeBlocker(def(), def({ options: ["Organic"] }), styles)).toBeNull();
  });
});
