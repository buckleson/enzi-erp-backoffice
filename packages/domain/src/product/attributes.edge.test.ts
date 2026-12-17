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
  type AttributeField,
  type StyleValues,
} from "./attributes";

const GROUPS = ["Brand and range", "Fabric", "Fit and construction", "Care", "Label and origin", "Per SKU"];
const AC_KEYS = [
  "brand", "collection", "activity", "technology",
  "fabric", "composition", "gsm", "weave", "stretch", "finish",
  "fit", "neck", "sleeve", "length", "rise", "closure", "pockets", "pattern", "reflective",
  "washCare", "iron", "dryClean",
  "countryOfOrigin", "manufacturer", "packer", "netQuantity",
  "weightGrams",
];

const path = { divisionId: "d1", sectionId: "s1", departmentId: "p1", requiredKeys: [] as string[] };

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

const field = (over: Partial<AttributeField> = {}): AttributeField => ({
  key: "f",
  label: "Field",
  type: "text",
  group: "Fabric",
  appliesTo: "style",
  required: false,
  ...over,
});

describe("catalogue invariants (AC1, AC2, R7)", () => {
  it("contains every AC key exactly once", () => {
    const keys = STANDARD_ATTRIBUTES.map((a) => a.key);
    for (const k of AC_KEYS) expect(keys.filter((x) => x === k)).toHaveLength(1);
  });

  it("core and standard keys never overlap and are unique overall", () => {
    const std = new Set(STANDARD_ATTRIBUTES.map((a) => a.key));
    for (const c of CORE_STYLE_FIELDS) expect(std.has(c)).toBe(false);
    const all = [...CORE_STYLE_FIELDS, ...std];
    expect(new Set(all).size).toBe(all.length);
    expect(all.length).toBeGreaterThanOrEqual(40);
  });

  it("core fields are exactly the 18 in the AC", () => {
    expect([...CORE_STYLE_FIELDS].sort()).toEqual(
      [
        "name", "code", "department", "division", "section", "category", "gender", "season", "colours",
        "sizes", "mrp", "memberPrice", "cost", "hsn", "itc", "unit", "status", "launchOn",
      ].sort(),
    );
  });

  it("every standard field sits in one of the six named groups and every group is used", () => {
    for (const a of STANDARD_ATTRIBUTES) expect(GROUPS).toContain(a.group);
    for (const g of GROUPS) expect(STANDARD_ATTRIBUTES.some((a) => a.group === g)).toBe(true);
  });

  it("every standard field has a non-empty label and a known type", () => {
    for (const a of STANDARD_ATTRIBUTES) {
      expect(a.label.trim().length).toBeGreaterThan(0);
      expect(["text", "number", "date", "pick"]).toContain(a.type);
    }
  });

  it("pick fields carry unique, non-empty, trimmed options; others carry none", () => {
    for (const a of STANDARD_ATTRIBUTES) {
      if (a.type === "pick") {
        expect(a.options && a.options.length).toBeGreaterThan(0);
        const norm = a.options!.map((o) => o.trim().toLowerCase());
        expect(new Set(norm).size).toBe(norm.length);
        for (const o of a.options!) {
          expect(o.trim()).toBe(o);
          expect(o.length).toBeGreaterThan(0);
        }
      } else {
        expect(a.options).toBeUndefined();
      }
    }
  });

  it("fit has the AC options in order", () => {
    const fit = STANDARD_ATTRIBUTES.find((a) => a.key === "fit");
    expect(fit?.type).toBe("pick");
    expect(fit?.options).toEqual(["Slim", "Regular", "Relaxed", "Oversized", "Compression"]);
  });

  it("only weightGrams is per SKU, and it lives in the Per SKU group", () => {
    const sku = STANDARD_ATTRIBUTES.filter((a) => a.appliesTo === "sku").map((a) => a.key);
    expect(sku).toEqual(["weightGrams"]);
    expect(STANDARD_ATTRIBUTES.filter((a) => a.group === "Per SKU").map((a) => a.key)).toEqual(["weightGrams"]);
  });

  it("numeric fields are numbers", () => {
    for (const k of ["gsm", "pockets", "netQuantity", "weightGrams"]) {
      expect(STANDARD_ATTRIBUTES.find((a) => a.key === k)?.type).toBe("number");
    }
  });
});

describe("AttributeDefinitionSchema refinements (AC3, R8)", () => {
  const issues = (d: unknown) => {
    const r = AttributeDefinitionSchema.safeParse(d);
    return r.success ? [] : r.error.issues.map((i) => i.message);
  };

  it("accepts each type in its minimal valid shape", () => {
    for (const type of ["text", "number", "date"] as const) {
      expect(AttributeDefinitionSchema.safeParse(def({ type, options: undefined })).success).toBe(true);
    }
    expect(AttributeDefinitionSchema.safeParse(def({ options: ["One"] })).success).toBe(true);
  });

  it("pick with no options key, or an empty list, is refused", () => {
    expect(issues(def({ options: undefined }))).toContain("Add at least one option.");
    expect(issues(def({ options: [] }))).toContain("Add at least one option.");
  });

  it("non-pick with options, even an empty list, is refused", () => {
    expect(issues(def({ type: "text", options: ["A"] }))).toContain("Only a pick list has options.");
    expect(issues(def({ type: "number", options: [] }))).toContain("Only a pick list has options.");
    expect(issues(def({ type: "date", options: ["2026-01-01"] }))).toContain("Only a pick list has options.");
  });

  it("duplicate options by case or surrounding spaces are refused", () => {
    expect(issues(def({ options: ["Recycled", "recycled"] }))).toContain("Each option must be different.");
    expect(issues(def({ options: ["Recycled", "  Recycled "] }))).toContain("Each option must be different.");
    expect(issues(def({ options: ["A", "B", "a"] }))).toContain("Each option must be different.");
  });

  it("blank or whitespace-only option is refused", () => {
    expect(AttributeDefinitionSchema.safeParse(def({ options: ["A", ""] })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ options: ["A", "   "] })).success).toBe(false);
  });

  it("distinct options that only look similar are accepted", () => {
    expect(AttributeDefinitionSchema.safeParse(def({ options: ["2-way", "4-way", "2 way"] })).success).toBe(true);
  });

  it("level shapes: all without id, each other kind with id", () => {
    expect(AttributeDefinitionSchema.safeParse(def({ level: { kind: "all" } })).success).toBe(true);
    for (const kind of ["division", "section", "department"] as const) {
      expect(AttributeDefinitionSchema.safeParse(def({ level: { kind, id: "x1" } })).success).toBe(true);
      expect(AttributeDefinitionSchema.safeParse({ ...def(), level: { kind } }).success).toBe(false);
      expect(AttributeDefinitionSchema.safeParse(def({ level: { kind, id: "" } })).success).toBe(false);
    }
  });

  it("unknown level kind, type, appliesTo or status is refused", () => {
    expect(AttributeDefinitionSchema.safeParse({ ...def(), level: { kind: "category", id: "c" } }).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse({ ...def(), type: "boolean" }).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse({ ...def(), appliesTo: "colour" }).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse({ ...def(), status: "deleted" }).success).toBe(false);
  });

  it("empty or blank label and group, empty id or key are refused", () => {
    expect(AttributeDefinitionSchema.safeParse(def({ label: "   " })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ group: "" })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ id: "" })).success).toBe(false);
    expect(AttributeDefinitionSchema.safeParse(def({ key: "" })).success).toBe(false);
  });

  it("a key equal to any standard key is refused", () => {
    for (const a of STANDARD_ATTRIBUTES) {
      expect(issues(def({ key: a.key }))).toContain("That key is already a standard field.");
    }
  });

  it("missing required boolean is refused", () => {
    const { required: _r, ...rest } = def();
    expect(AttributeDefinitionSchema.safeParse(rest).success).toBe(false);
  });
});

describe("keyOf (AC3)", () => {
  const refused = (label: string) => expect(() => keyOf(label)).toThrow(/\.$/);

  it("lower-cases and joins words with single hyphens", () => {
    expect(keyOf("Inseam in cm")).toBe("inseam-in-cm");
    expect(keyOf("  Inseam   In  CM  ")).toBe("inseam-in-cm");
  });

  it("collapses punctuation runs and trims edge hyphens", () => {
    expect(keyOf("UV / SPF (rating)!")).toBe("uv-spf-rating");
    expect(keyOf("--Hem__drop--")).toBe("hem-drop");
    expect(keyOf("Sweat-wicking %")).toBe("sweat-wicking");
  });

  it("keeps leading digits", () => {
    expect(keyOf("3D knit")).toBe("3d-knit");
    expect(keyOf("2026 drop")).toBe("2026-drop");
  });

  it("drops non-ASCII letters", () => {
    expect(keyOf("Café fit")).toBe("caf-fit");
  });

  it("is stable on its own output", () => {
    expect(keyOf(keyOf("Inseam in cm"))).toBe("inseam-in-cm");
  });

  it("refuses empty, blank, punctuation-only and all-unicode labels", () => {
    for (const s of ["", "   ", "---", "!!!", "éè", "हिं"]) refused(s);
    expect(() => keyOf("")).toThrow("Give the field a name with letters or digits.");
  });

  it("refuses a label whose slug is a standard key, any case or padding", () => {
    for (const s of ["Brand", "brand", "  FABRIC ", "Fit!", "gsm"]) {
      expect(() => keyOf(s)).toThrow("That name is already a standard field.");
    }
  });

  it("returns a key the schema accepts", () => {
    const key = keyOf("Inseam in cm");
    expect(AttributeDefinitionSchema.safeParse(def({ key, type: "number", options: undefined })).success).toBe(true);
  });
});

describe("fieldsFor (AC4, R10, D9)", () => {
  const stdStyle = STANDARD_ATTRIBUTES.filter((a) => a.appliesTo === "style").map((a) => a.key);

  it("no founder fields: exactly the standard style fields in catalogue order", () => {
    expect(fieldsFor(path, [], "style").map((f) => f.key)).toEqual(stdStyle);
  });

  it("sku: only weightGrams plus sku founder fields", () => {
    const defs = [def({ key: "barcodeNote", label: "Barcode note", type: "text", options: undefined, appliesTo: "sku" })];
    expect(fieldsFor(path, defs, "sku").map((f) => f.key)).toEqual(["weightGrams", "barcodeNote"]);
    expect(fieldsFor(path, defs, "style").map((f) => f.key)).not.toContain("barcodeNote");
  });

  it("matches founder fields at all, division, section and department of the path", () => {
    const defs = [
      def({ id: "1", key: "a", label: "A", level: { kind: "all" } }),
      def({ id: "2", key: "b", label: "B", level: { kind: "division", id: "d1" } }),
      def({ id: "3", key: "c", label: "C", level: { kind: "section", id: "s1" } }),
      def({ id: "4", key: "d", label: "D", level: { kind: "department", id: "p1" } }),
    ];
    expect(fieldsFor(path, defs, "style").slice(stdStyle.length).map((f) => f.key)).toEqual(["a", "b", "c", "d"]);
  });

  it("excludes another division, section or department", () => {
    const defs = [
      def({ id: "2", key: "b", label: "B", level: { kind: "division", id: "d2" } }),
      def({ id: "3", key: "c", label: "C", level: { kind: "section", id: "s2" } }),
      def({ id: "4", key: "d", label: "D", level: { kind: "department", id: "p2" } }),
    ];
    expect(fieldsFor(path, defs, "style")).toHaveLength(stdStyle.length);
  });

  it("an id matching the path at the wrong kind does not apply", () => {
    const defs = [
      def({ id: "1", key: "a", label: "A", level: { kind: "division", id: "p1" } }),
      def({ id: "2", key: "b", label: "B", level: { kind: "department", id: "d1" } }),
      def({ id: "3", key: "c", label: "C", level: { kind: "section", id: "d1" } }),
    ];
    expect(fieldsFor(path, defs, "style")).toHaveLength(stdStyle.length);
  });

  it("retired definitions never apply, even at all", () => {
    const defs = [def({ status: "retired" }), def({ id: "2", key: "k", label: "K", status: "retired", appliesTo: "sku" })];
    expect(fieldsFor(path, defs, "style")).toHaveLength(stdStyle.length);
    expect(fieldsFor(path, defs, "sku").map((f) => f.key)).toEqual(["weightGrams"]);
  });

  it("standard required comes from requiredKeys only; unknown keys ignored", () => {
    const fields = fieldsFor({ ...path, requiredKeys: ["fabric", "weightGrams", "nope"] }, [], "style");
    expect(fields.filter((f) => f.required).map((f) => f.key)).toEqual(["fabric"]);
    const sku = fieldsFor({ ...path, requiredKeys: ["weightGrams"] }, [], "sku");
    expect(sku[0]).toMatchObject({ key: "weightGrams", required: true });
    expect(fieldsFor(path, [], "style").some((f) => f.required)).toBe(false);
  });

  it("founder required follows the definition", () => {
    const fields = fieldsFor(path, [def({ required: true })], "style");
    expect(fields.at(-1)).toMatchObject({ key: "sustainability", required: true });
  });

  it("founder fields come after all standard ones, sorted by label not key or input order", () => {
    const defs = [
      def({ id: "1", key: "aaa", label: "Zip pull" }),
      def({ id: "2", key: "zzz", label: "Back print" }),
      def({ id: "3", key: "mmm", label: "Mesh panel" }),
    ];
    const keys = fieldsFor(path, defs, "style").map((f) => f.key);
    expect(keys.slice(0, stdStyle.length)).toEqual(stdStyle);
    expect(keys.slice(stdStyle.length)).toEqual(["zzz", "mmm", "aaa"]);
  });

  it("copies founder options, group and type; omits options for non-pick", () => {
    const fields = fieldsFor(path, [def(), def({ id: "2", key: "t", label: "T", type: "text", options: undefined })], "style");
    const s = fields.find((f) => f.key === "sustainability")!;
    expect(s).toMatchObject({ type: "pick", options: ["Recycled", "Organic"], group: "Brand and range" });
    expect("options" in fields.find((f) => f.key === "t")!).toBe(false);
  });

  it("does not mutate the input definitions order", () => {
    const defs = [def({ id: "1", key: "b", label: "B" }), def({ id: "2", key: "a", label: "A" })];
    fieldsFor(path, defs, "style");
    expect(defs.map((d) => d.key)).toEqual(["b", "a"]);
  });
});

describe("checkValues (AC5, AC7, D9, R9)", () => {
  const num = field({ key: "n", label: "Inseam", type: "number" });
  const date = field({ key: "d", label: "Drop date", type: "date" });
  const pick = field({ key: "p", label: "Fit", type: "pick", options: ["Slim", "Regular"] });
  const text = field({ key: "t", label: "Fabric" });

  it("all valid or empty non-required: no messages", () => {
    expect(checkValues([num, date, pick, text], {})).toEqual({});
    expect(checkValues([num, date, pick, text], { n: "", d: "  ", p: undefined, t: "" })).toEqual({});
  });

  it("required and empty: exact messages per type", () => {
    const req = [num, date, pick, text].map((f) => ({ ...f, required: true }));
    for (const v of [undefined, "", "   ", "\t\n"]) {
      expect(checkValues(req, { n: v, d: v, p: v, t: v })).toEqual({
        n: "Enter Inseam.",
        d: "Enter Drop date.",
        p: "Pick Fit.",
        t: "Enter Fabric.",
      });
    }
  });

  it("required number 0 is not empty", () => {
    expect(checkValues([{ ...num, required: true }], { n: 0 })).toEqual({});
  });

  it("numbers accepted: 0, negatives, decimals, numeric strings, exponent, padded", () => {
    for (const v of [0, -0, -5, 3.5, "12", "-1.25", "1e3", " 42 ", "0"]) {
      expect(checkValues([num], { n: v })).toEqual({});
    }
  });

  it("numbers refused: abc, NaN, Infinity, mixed text", () => {
    for (const v of ["abc", Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY, "Infinity", "12cm", "1,000"]) {
      expect(checkValues([num], { n: v })).toEqual({ n: "Enter a number." });
    }
  });

  it("real dates: leap day 2028 ok, 2027-02-29 refused, other bad shapes refused", () => {
    for (const v of ["2028-02-29", "2026-12-31", "2026-01-01"]) expect(checkValues([date], { d: v })).toEqual({});
    for (const v of ["2027-02-29", "2026-13-01", "2026-04-31", "2026-1-5", "17/12/2026", "2026-12-17T00:00", " 2026-12-17"]) {
      expect(checkValues([date], { d: v })).toEqual({ d: "Use a real date." });
    }
  });

  it("a number given for a date is refused", () => {
    expect(checkValues([date], { d: 20261217 })).toEqual({ d: "Use a real date." });
  });

  it("pick: exact option ok, case or padding mismatch refused, unknown refused", () => {
    expect(checkValues([pick], { p: "Slim" })).toEqual({});
    for (const v of ["slim", "SLIM", " Slim", "Slim ", "Oversized"]) {
      expect(checkValues([pick], { p: v })).toEqual({ p: "Pick one of the listed values." });
    }
  });

  it("pick: a number value is refused", () => {
    expect(checkValues([field({ key: "p", type: "pick", options: ["1", "2"] })], { p: 1 })).toEqual({
      p: "Pick one of the listed values.",
    });
  });

  it("text accepts anything non-empty, including a number", () => {
    expect(checkValues([text], { t: "x" })).toEqual({});
    expect(checkValues([text], { t: 5 })).toEqual({});
  });

  it("keys not in fields are ignored, even invalid ones (D9)", () => {
    expect(checkValues([text], { t: "Cotton", other: "abc", gsm: "heavy" })).toEqual({});
  });

  it("a value for another department's founder field is ignored", () => {
    const defs = [def({ key: "inseam", label: "Inseam", type: "number", options: undefined, level: { kind: "department", id: "p2" } })];
    const fields = fieldsFor(path, defs, "style");
    expect(checkValues(fields, { inseam: "abc" })).toEqual({});
  });

  it("reports every bad field at once, only bad ones", () => {
    expect(checkValues([num, date, pick, text], { n: "x", d: "2027-02-29", p: "slim", t: "ok" })).toEqual({
      n: "Enter a number.",
      d: "Use a real date.",
      p: "Pick one of the listed values.",
    });
  });

  it("empty fields list returns no messages", () => {
    expect(checkValues([], { anything: "abc" })).toEqual({});
  });
});

describe("definitionChangeBlocker (AC6, D10)", () => {
  const styleWith = (v: string | number): StyleValues[] => [{ attributes: { sustainability: v } }];
  const skuWith = (v: string | number): StyleValues[] => [{ skuAttributes: { sku1: {}, sku2: { sustainability: v } } }];
  const none: StyleValues[] = [{}, { attributes: { other: "x" } }, { skuAttributes: { s: { other: 1 } } }];

  const TYPE = "The type cannot change once a style has a value for this field.";
  const LEVEL = "The level cannot change once a style has a value for this field.";
  const APPLIES = "Style or each SKU cannot change once a style has a value for this field.";

  it("no change at all is allowed, used or not", () => {
    expect(definitionChangeBlocker(def(), def(), styleWith("Recycled"))).toBeNull();
    expect(definitionChangeBlocker(def(), def(), [])).toBeNull();
  });

  it("type frozen with a style value, a sku value; free without", () => {
    const after = def({ type: "text", options: undefined });
    expect(definitionChangeBlocker(def(), after, styleWith("Recycled"))).toBe(TYPE);
    expect(definitionChangeBlocker(def(), after, skuWith("Recycled"))).toBe(TYPE);
    expect(definitionChangeBlocker(def(), after, none)).toBeNull();
    expect(definitionChangeBlocker(def(), after, [])).toBeNull();
  });

  it("level frozen: all -> department, department id change, kind change with same id", () => {
    const dep = (id: string) => def({ level: { kind: "department", id } });
    const sec = (id: string) => def({ level: { kind: "section", id } });
    expect(definitionChangeBlocker(def(), dep("p1"), styleWith("Organic"))).toBe(LEVEL);
    expect(definitionChangeBlocker(dep("p1"), dep("p2"), styleWith("Organic"))).toBe(LEVEL);
    expect(definitionChangeBlocker(dep("x"), sec("x"), skuWith("Organic"))).toBe(LEVEL);
    expect(definitionChangeBlocker(dep("p1"), def(), skuWith("Organic"))).toBe(LEVEL);
    expect(definitionChangeBlocker(dep("p1"), dep("p1"), styleWith("Organic"))).toBeNull();
    expect(definitionChangeBlocker(dep("p1"), dep("p2"), none)).toBeNull();
  });

  it("appliesTo frozen once any value exists, free without", () => {
    expect(definitionChangeBlocker(def(), def({ appliesTo: "sku" }), styleWith("Recycled"))).toBe(APPLIES);
    expect(definitionChangeBlocker(def({ appliesTo: "sku" }), def(), skuWith("Recycled"))).toBe(APPLIES);
    expect(definitionChangeBlocker(def(), def({ appliesTo: "sku" }), none)).toBeNull();
  });

  it("a falsy value (0 or empty string) still counts as existing", () => {
    const n = def({ type: "number", options: undefined });
    expect(definitionChangeBlocker(n, def({ type: "text", options: undefined }), styleWith(0))).toBe(TYPE);
    expect(definitionChangeBlocker(n, { ...n, appliesTo: "sku" }, skuWith(0))).toBe(APPLIES);
  });

  it("a value under another key does not freeze", () => {
    expect(definitionChangeBlocker(def(), def({ appliesTo: "sku" }), [{ attributes: { brand: "Enzi" } }])).toBeNull();
  });

  it("label, required, group change and added options are allowed while used", () => {
    const used = styleWith("Recycled");
    expect(definitionChangeBlocker(def(), def({ label: "Eco" }), used)).toBeNull();
    expect(definitionChangeBlocker(def(), def({ required: true }), used)).toBeNull();
    expect(definitionChangeBlocker(def(), def({ group: "Fabric" }), used)).toBeNull();
    expect(definitionChangeBlocker(def(), def({ options: ["Recycled", "Organic", "Hemp"] }), used)).toBeNull();
  });

  it("removing an unused option is allowed; an option in use is refused with its name", () => {
    expect(definitionChangeBlocker(def(), def({ options: ["Recycled"] }), styleWith("Recycled"))).toBeNull();
    expect(definitionChangeBlocker(def(), def({ options: ["Organic"] }), styleWith("Recycled"))).toBe(
      'The option "Recycled" is in use and cannot be removed.',
    );
    expect(definitionChangeBlocker(def(), def({ options: ["Organic"] }), skuWith("Recycled"))).toBe(
      'The option "Recycled" is in use and cannot be removed.',
    );
  });

  it("removing every option when none is used is allowed", () => {
    expect(definitionChangeBlocker(def(), def({ options: ["New"] }), none)).toBeNull();
  });

  it("in-use check looks across many styles", () => {
    const styles: StyleValues[] = [{ attributes: { sustainability: "Organic" } }, { attributes: { sustainability: "Recycled" } }];
    expect(definitionChangeBlocker(def(), def({ options: ["Organic"] }), styles)).toBe(
      'The option "Recycled" is in use and cannot be removed.',
    );
  });

  it("re-casing an option in use is refused (stored value would stop matching)", () => {
    // Pick checks are exact (AC5, AC7), so "Recycled" -> "recycled" breaks every stored "Recycled".
    expect(definitionChangeBlocker(def(), def({ options: ["recycled", "Organic"] }), styleWith("Recycled"))).not.toBeNull();
  });
});
