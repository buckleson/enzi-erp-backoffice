import { z } from "zod";
import { isRealDate } from "../dates";

export const ATTRIBUTE_TYPES = ["text", "number", "date", "pick"] as const;
export const ATTRIBUTE_APPLIES_TO = ["style", "sku"] as const;
export type AttributeType = (typeof ATTRIBUTE_TYPES)[number];
export type AttributeAppliesTo = (typeof ATTRIBUTE_APPLIES_TO)[number];

export type StandardAttribute = {
  key: string;
  label: string;
  type: AttributeType;
  options?: string[];
  group: string;
  appliesTo: AttributeAppliesTo;
};

const std = (
  group: string,
  key: string,
  label: string,
  type: AttributeType = "text",
  options?: string[],
  appliesTo: AttributeAppliesTo = "style",
): StandardAttribute => ({ key, label, type, group, appliesTo, ...(options ? { options } : {}) });

const B = "Brand and range";
const F = "Fabric";
const C = "Fit and construction";
const R = "Care";
const L = "Label and origin";
const S = "Per SKU";

export const STANDARD_ATTRIBUTES: StandardAttribute[] = [
  std(B, "brand", "Brand"),
  std(B, "collection", "Collection"),
  std(B, "activity", "Activity", "pick", ["Training", "Running", "Yoga", "Lounge", "Everyday"]),
  std(B, "technology", "Technology"),
  std(F, "fabric", "Fabric"),
  std(F, "composition", "Composition"),
  std(F, "gsm", "Fabric weight (GSM)", "number"),
  std(F, "weave", "Weave", "pick", ["Knit", "Woven", "Fleece", "Mesh"]),
  std(F, "stretch", "Stretch", "pick", ["None", "2-way", "4-way"]),
  std(F, "finish", "Finish"),
  std(C, "fit", "Fit", "pick", ["Slim", "Regular", "Relaxed", "Oversized", "Compression"]),
  std(C, "neck", "Neck", "pick", ["Round", "V-neck", "Hooded", "Collar", "Mock", "None"]),
  std(C, "sleeve", "Sleeve", "pick", ["Sleeveless", "Short", "Three-quarter", "Long"]),
  std(C, "length", "Length", "pick", ["Cropped", "Regular", "Long"]),
  std(C, "rise", "Rise", "pick", ["Low", "Mid", "High"]),
  std(C, "closure", "Closure", "pick", ["Pull-on", "Zip", "Button", "Drawstring"]),
  std(C, "pockets", "Pockets", "number"),
  std(C, "pattern", "Pattern", "pick", ["Solid", "Striped", "Printed", "Colour-block"]),
  std(C, "reflective", "Reflective details", "pick", ["Yes", "No"]),
  std(R, "washCare", "Wash care"),
  std(R, "iron", "Ironing", "pick", ["Do not iron", "Low heat", "Medium heat", "High heat"]),
  std(R, "dryClean", "Dry clean", "pick", ["Yes", "No"]),
  std(L, "countryOfOrigin", "Country of origin"),
  std(L, "manufacturer", "Manufacturer"),
  std(L, "packer", "Packer"),
  std(L, "netQuantity", "Net quantity", "number"),
  std(S, "weightGrams", "Weight in grams", "number", undefined, "sku"),
];

export const CORE_STYLE_FIELDS = [
  "name", "code", "department", "division", "section", "category", "gender", "season", "colours",
  "sizes", "mrp", "memberPrice", "cost", "hsn", "itc", "unit", "status", "launchOn",
] as const;

const record = {
  id: z.string().min(1),
  createdAt: z.string(),
  updatedAt: z.string(),
};

const STANDARD_KEYS = new Set(STANDARD_ATTRIBUTES.map((a) => a.key));

const slug = (text: string) =>
  text
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const STANDARD_SLUGS = new Set(STANDARD_ATTRIBUTES.flatMap((a) => [slug(a.key.replace(/([a-z])([A-Z])/g, "$1 $2")), slug(a.label)]));

/** Slug of a label, e.g. "Inseam in cm" -> "inseam-in-cm". Throws for an empty slug or one that matches a standard field's key or label. */
export function keyOf(label: string): string {
  const key = slug(label);
  if (!key) throw new Error("Give the field a name with letters or digits.");
  if (STANDARD_SLUGS.has(key)) throw new Error("That name is already a standard field.");
  return key;
}

export const AttributeDefinitionSchema = z
  .object({
    ...record,
    key: z.string().min(1),
    label: z.string().trim().min(1),
    type: z.enum(ATTRIBUTE_TYPES),
    options: z.array(z.string().trim().min(1)).optional(),
    level: z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("all") }),
      z.object({ kind: z.enum(["division", "section", "department"]), id: z.string().min(1) }),
    ]),
    appliesTo: z.enum(ATTRIBUTE_APPLIES_TO),
    required: z.boolean(),
    group: z.string().trim().min(1),
    status: z.enum(["active", "retired"]),
  })
  .superRefine((d, ctx) => {
    if (STANDARD_KEYS.has(d.key)) {
      ctx.addIssue({ code: "custom", path: ["key"], message: "That key is already a standard field." });
    }
    if (d.type !== "pick") {
      if (d.options !== undefined) {
        ctx.addIssue({ code: "custom", path: ["options"], message: "Only a pick list has options." });
      }
      return;
    }
    if (!d.options || d.options.length < 1) {
      ctx.addIssue({ code: "custom", path: ["options"], message: "Add at least one option." });
      return;
    }
    const seen = new Set<string>();
    for (const o of d.options) {
      const k = o.trim().toLowerCase();
      if (seen.has(k)) {
        ctx.addIssue({ code: "custom", path: ["options"], message: "Each option must be different." });
        return;
      }
      seen.add(k);
    }
  });
export type AttributeDefinition = z.infer<typeof AttributeDefinitionSchema>;

export type AttributeField = {
  key: string;
  label: string;
  type: AttributeType;
  options?: string[];
  group: string;
  appliesTo: AttributeAppliesTo;
  required: boolean;
};

export type AttributePath = {
  divisionId: string;
  sectionId: string;
  departmentId: string;
  requiredKeys: string[];
};

/** Fields to show for a department: standard ones in catalogue order, then active founder fields (by label) at "all" or one of the path's levels. */
export function fieldsFor(
  path: AttributePath,
  defs: AttributeDefinition[],
  appliesTo: AttributeAppliesTo,
): AttributeField[] {
  const standard = STANDARD_ATTRIBUTES.filter((a) => a.appliesTo === appliesTo).map(
    (a): AttributeField => ({ ...a, required: path.requiredKeys.includes(a.key) }),
  );
  const ids = { division: path.divisionId, section: path.sectionId, department: path.departmentId };
  const founder = defs
    .filter(
      (d) =>
        d.status === "active" &&
        d.appliesTo === appliesTo &&
        (d.level.kind === "all" || ids[d.level.kind] === d.level.id),
    )
    .sort((a, b) => a.label.localeCompare(b.label))
    .map(
      (d): AttributeField => ({
        key: d.key,
        label: d.label,
        type: d.type,
        ...(d.options ? { options: d.options } : {}),
        group: d.group,
        appliesTo: d.appliesTo,
        required: d.required,
      }),
    );
  return [...standard, ...founder];
}

const isEmpty = (v: string | number | undefined) => v === undefined || (typeof v === "string" && v.trim() === "");

/** Messages by field key; keys not in `fields` are ignored (their values are kept, not checked). */
export function checkValues(
  fields: AttributeField[],
  values: Record<string, string | number | undefined>,
): Record<string, string> {
  const out: Record<string, string> = {};
  for (const f of fields) {
    const v = values[f.key];
    if (isEmpty(v)) {
      if (f.required) out[f.key] = `${f.type === "pick" ? "Pick" : "Enter"} ${f.label}.`;
      continue;
    }
    if (f.type === "number") {
      const n = typeof v === "number" ? v : Number(String(v).trim());
      if (!Number.isFinite(n)) out[f.key] = "Enter a number.";
    } else if (f.type === "date") {
      if (typeof v !== "string" || !isRealDate(v)) out[f.key] = "Use a real date.";
    } else if (f.type === "pick") {
      if (typeof v !== "string" || !(f.options ?? []).includes(v)) out[f.key] = "Pick one of the listed values.";
    }
  }
  return out;
}

export type StyleValues = {
  attributes?: Record<string, string | number>;
  skuAttributes?: Record<string, Record<string, string | number>>;
};

function valuesOf(key: string, styles: StyleValues[]): (string | number)[] {
  const out: (string | number)[] = [];
  for (const s of styles) {
    const v = s.attributes?.[key];
    if (v !== undefined) out.push(v);
    for (const sku of Object.values(s.skuAttributes ?? {})) {
      const w = sku[key];
      if (w !== undefined) out.push(w);
    }
  }
  return out;
}

const sameLevel = (a: AttributeDefinition["level"], b: AttributeDefinition["level"]) =>
  a.kind === b.kind && (a.kind === "all" || (b.kind !== "all" && a.id === b.id));

/** D10: a sentence when the change is not allowed, else null. */
export function definitionChangeBlocker(
  before: AttributeDefinition,
  after: AttributeDefinition,
  styles: StyleValues[],
): string | null {
  const used = valuesOf(before.key, styles);
  if (used.length > 0) {
    if (before.type !== after.type) return "The type cannot change once a style has a value for this field.";
    if (!sameLevel(before.level, after.level)) return "The level cannot change once a style has a value for this field.";
    if (before.appliesTo !== after.appliesTo) {
      return "Style or each SKU cannot change once a style has a value for this field.";
    }
  }
  if (before.type === "pick") {
    const kept = new Set(after.options ?? []);
    const gone = (before.options ?? []).find((o) => !kept.has(o) && used.some((v) => v === o));
    if (gone !== undefined) return `The option "${gone}" is in use and cannot be removed.`;
  }
  return null;
}
