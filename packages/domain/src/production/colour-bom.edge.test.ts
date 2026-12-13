import { describe, expect, it } from "vitest";

import type { FxRate, Material } from "../masters";
import type { PriceListEntry } from "../procurement/price-list";
import type { Actor } from "../procurement/requisition";
import { costSheet } from "./costing";
import {
  approve,
  BomLineSchema,
  bomFor,
  createTechPack,
  newVersion,
  submit,
  TechPackSchema,
  updateDraft,
  validateContent,
  type BomLine,
  type TechPack,
  type TechPackContent,
} from "./tech-pack";

const user = (role: Actor["role"]): Actor => ({ id: `u-${role}`, name: role, role });
const ctx = (role: Actor["role"]) => ({ user: user(role), at: "2026-12-10T10:00:00.000Z" });

const line = (materialId: string, colourCode?: string, qtyPerGarment = 1): BomLine => ({
  materialId,
  qtyPerGarment,
  uom: "m",
  ...(colourCode !== undefined ? { colourCode } : {}),
});
const check = (bom: BomLine[]) => validateContent({ poms: [], bom, cmtRate: 0 });

const pack = (over: Partial<TechPack> = {}): TechPack => ({
  id: "tp1",
  createdAt: "t",
  updatedAt: "t",
  number: "TP-000001",
  styleId: "st1",
  version: 1,
  status: "draft",
  constructionNotes: "n",
  changeNote: "",
  poms: [],
  bom: [line("m1")],
  cmtRate: 100,
  currency: "INR",
  attachments: [],
  history: [],
  ...over,
});

const content = (bom: BomLine[]): TechPackContent => ({
  constructionNotes: "",
  changeNote: "",
  poms: [],
  bom,
  cmtRate: 0,
  currency: "INR",
  attachments: [],
});

const MIX = /both/;
const TWICE = /twice/;

describe("AC1 BomLine colourCode", () => {
  it("is optional and, when given, must be non-empty", () => {
    expect(BomLineSchema.safeParse(line("a")).success).toBe(true);
    expect(BomLineSchema.safeParse(line("a", "red")).success).toBe(true);
    expect(BomLineSchema.safeParse(line("a", "")).success).toBe(false);
  });

  it("keeps a single-character colour code (boundary of min 1)", () => {
    expect(BomLineSchema.safeParse(line("a", "R")).success).toBe(true);
  });

  it("rejects a non-string colour code", () => {
    expect(BomLineSchema.safeParse({ ...line("a"), colourCode: 7 }).success).toBe(false);
    expect(BomLineSchema.safeParse({ ...line("a"), colourCode: null }).success).toBe(false);
  });

  it("documents current behaviour: whitespace-only colour code is accepted by the schema (ambiguity)", () => {
    expect(BomLineSchema.safeParse(line("a", "  ")).success).toBe(true);
  });
});

describe("AC2 validateContent colour rules", () => {
  it("accepts an empty BOM", () => {
    expect(check([])).toBeNull();
  });

  it("accepts many colours of one material alongside other uncoloured materials", () => {
    expect(check([line("a"), line("b", "red"), line("b", "blue"), line("b", "green"), line("c")])).toBeNull();
  });

  it("accepts the same colour on different materials", () => {
    expect(check([line("a", "red"), line("b", "red")])).toBeNull();
  });

  it("refuses a mix even when the conflicting line is far down the list", () => {
    expect(check([line("a", "red"), line("b"), line("c"), line("a")])).toMatch(MIX);
  });

  it("refuses a mix for one material only, not for others", () => {
    expect(check([line("a"), line("b", "red"), line("b")])).toMatch(MIX);
  });

  it("refuses a duplicate (material, colour) when not adjacent", () => {
    expect(check([line("a", "red"), line("a", "blue"), line("a", "red")])).toMatch(TWICE);
  });

  it("still refuses an uncoloured duplicate (old rule kept)", () => {
    expect(check([line("a"), line("b"), line("a")])).toMatch(TWICE);
  });

  it("treats case variants as distinct colours (documents current behaviour; ambiguity EMB vs emb)", () => {
    expect(check([line("a", "EMB"), line("a", "emb")])).toBeNull();
  });

  it("does not confuse key separators: material 'a' colour 'b|c' vs material 'a|b' colour 'c'", () => {
    expect(check([line("a", "b|c"), line("a|b", "c")])).toBeNull();
  });

  it("checks quantity before the colour rules", () => {
    expect(check([line("a"), line("a", "red", 0)])).toMatch(/quantity/);
  });

  it("documents current behaviour: validateContent alone does not reject an empty colour code (schema does)", () => {
    const r = check([line("a", ""), line("b")]);
    expect(r).toBeNull();
  });

  it("an empty-string coloured line counts as coloured, so mixing with an uncoloured line is refused", () => {
    expect(check([line("a"), line("a", "")])).toMatch(MIX);
  });
});

describe("AC2 validation wired into the lifecycle", () => {
  it("createTechPack refuses a mixed BOM and accepts a coloured one", () => {
    expect(createTechPack([], "st1", content([line("a"), line("a", "red")]), ctx("designer")).ok).toBe(false);
    const r = createTechPack([], "st1", content([line("a", "red"), line("a", "blue")]), ctx("designer"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.patch.bom).toEqual([line("a", "red"), line("a", "blue")]);
  });

  it("updateDraft runs the new validation on a changed BOM", () => {
    const r = updateDraft(pack(), { bom: [line("a", "red"), line("a", "red")] }, ctx("designer"));
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.error).toMatch(TWICE);
    expect(updateDraft(pack(), { bom: [line("a", "red"), line("a")] }, ctx("designer")).ok).toBe(false);
  });

  it("updateDraft accepts colour lines and keeps their colour codes", () => {
    const bom = [line("a"), line("b", "red"), line("b", "blue")];
    const r = updateDraft(pack(), { bom }, ctx("designer"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.patch.bom).toEqual(bom);
  });

  it("updateDraft of another field revalidates the stored BOM", () => {
    const bad = pack({ bom: [line("a"), line("a", "red")] });
    expect(updateDraft(bad, { cmtRate: 5 }, ctx("designer")).ok).toBe(false);
  });

  it("submit refuses a draft whose stored BOM mixes colours", () => {
    expect(submit(pack({ bom: [line("a", "red"), line("a")] }), ctx("designer")).ok).toBe(false);
    expect(submit(pack({ bom: [line("a", "red"), line("a", "blue")] }), ctx("designer")).ok).toBe(true);
  });

  it("approve leaves the BOM untouched (patch carries no bom)", () => {
    const p = pack({ status: "in-review", bom: [line("a", "red")] });
    const r = approve(p, [p], ctx("founder"));
    expect(r.ok).toBe(true);
    if (r.ok) expect(r.patch.approved).not.toHaveProperty("bom");
  });

  it("newVersion carries colour codes over as a deep copy", () => {
    const bom = [line("a"), line("b", "red"), line("b", "blue")];
    const approved = pack({ status: "approved", bom });
    const r = newVersion([approved], "st1", ctx("designer"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.bom).toEqual(bom);
    expect(r.patch.bom).not.toBe(approved.bom);
    expect(r.patch.bom[1]).not.toBe(approved.bom[1]);
    r.patch.bom[1].colourCode = "pink";
    expect(approved.bom[1].colourCode).toBe("red");
  });
});

describe("AC3 bomFor", () => {
  const bom = [line("a"), line("b", "red"), line("c"), line("b", "blue"), line("d", "red")];

  it("returns uncoloured plus that colour's lines in stored order", () => {
    expect(bomFor({ bom }, "red")).toEqual([line("a"), line("b", "red"), line("c"), line("d", "red")]);
  });

  it("returns only uncoloured lines for a colour with no specific lines or not in the style", () => {
    expect(bomFor({ bom }, "green")).toEqual([line("a"), line("c")]);
  });

  it("returns an empty list for an empty BOM", () => {
    expect(bomFor({ bom: [] }, "red")).toEqual([]);
  });

  it("returns only coloured lines when nothing is uncoloured", () => {
    expect(bomFor({ bom: [line("a", "red"), line("a", "blue")] }, "blue")).toEqual([line("a", "blue")]);
  });

  it("matches the colour exactly (case and whitespace sensitive; ambiguity)", () => {
    const b = [line("a", "EMB")];
    expect(bomFor({ bom: b }, "emb")).toEqual([]);
    expect(bomFor({ bom: b }, " EMB")).toEqual([]);
    expect(bomFor({ bom: b }, "EMB")).toEqual(b);
  });

  it("does not mutate the input", () => {
    const b = [line("a"), line("b", "red")];
    const snapshot = structuredClone(b);
    const out = bomFor({ bom: b }, "red");
    expect(out).not.toBe(b);
    expect(b).toEqual(snapshot);
  });

  it("treats an explicit undefined colour code as uncoloured", () => {
    const b: BomLine[] = [{ materialId: "a", qtyPerGarment: 1, uom: "m", colourCode: undefined }];
    expect(bomFor({ bom: b }, "red")).toHaveLength(1);
  });
});

const mat = (id: string): Material => ({ id, name: `M-${id}`, uom: "m" }) as Material;
const pl = (id: string, materialId: string, rate: number): PriceListEntry =>
  ({ id, materialId, supplierId: "s", rate, currency: "INR", validFrom: "2026-01-01" }) as PriceListEntry;
const fx = [{ id: "f", date: "2026-01-01", from: "USD", to: "INR", rate: 80 }] as FxRate[];
const PICK = "Some lines are colour-specific; pick a colour";

const sheet = (bom: BomLine[], colourCode?: string, priceLists = [pl("1", "a", 10), pl("2", "b", 5), pl("3", "c", 3)]) =>
  costSheet({
    techPack: { bom, cmtRate: 100, currency: "INR", targetCost: 120 },
    materials: [mat("a"), mat("b"), mat("c")],
    priceLists,
    fxRates: fx,
    style: { cost: 200, mrp: 1000 },
    date: "2026-06-01",
    ...(colourCode !== undefined ? { colourCode } : {}),
  });

describe("AC4 costSheet colourCode", () => {
  const bom = [line("a", undefined, 2), line("b", "red", 1), line("b", "blue", 3)];

  it("with a colour costs uncoloured + that colour's lines, totals follow", () => {
    const red = sheet(bom, "red");
    expect(red.lines.map((l) => [l.materialId, l.amount])).toEqual([["a", 20], ["b", 5]]);
    expect(red.totals).toMatchObject({ materials: 25, cmt: 100, perGarment: 125, gapToTarget: 5, gapToStyleCost: -75, pctOfMrp: 12.5 });
    expect(red.flags).toEqual([]);
    expect(sheet(bom, "blue").totals.materials).toBe(35);
  });

  it("without a colour costs uncoloured lines only and flags", () => {
    const s = sheet(bom);
    expect(s.lines.map((l) => l.materialId)).toEqual(["a"]);
    expect(s.totals).toMatchObject({ materials: 20, perGarment: 120, gapToTarget: 0 });
    expect(s.flags).toEqual([PICK]);
  });

  it("flags once, even with many coloured lines", () => {
    expect(sheet([line("b", "red"), line("b", "blue"), line("c", "red")]).flags.filter((f) => f === PICK)).toHaveLength(1);
  });

  it("with only coloured lines and no colour: no lines, CMT only, flagged", () => {
    const s = sheet([line("b", "red")]);
    expect(s.lines).toEqual([]);
    expect(s.totals).toMatchObject({ materials: 0, cmt: 100, perGarment: 100 });
    expect(s.flags).toEqual([PICK]);
  });

  it("a colour not in the style costs uncoloured lines only, without the pick flag", () => {
    const s = sheet(bom, "green");
    expect(s.lines.map((l) => l.materialId)).toEqual(["a"]);
    expect(s.flags).toEqual([]);
  });

  it("puts the pick flag before missing-rate flags", () => {
    const s = sheet([line("a"), line("c"), line("b", "red")], undefined, [pl("1", "a", 10)]);
    expect(s.flags).toEqual([PICK, "No rate for M-c"]);
  });

  it("with a colour, a missing rate on a colour line is flagged and not the pick flag", () => {
    const s = sheet(bom, "red", [pl("1", "a", 10)]);
    expect(s.flags).toEqual(["No rate for M-b"]);
    expect(s.totals.materials).toBe(20);
  });

  it("preserves the stored order of lines in the sheet", () => {
    const s = sheet([line("c", "red"), line("a"), line("b", "red")], "red");
    expect(s.lines.map((l) => l.materialId)).toEqual(["c", "a", "b"]);
  });

  it("documents current behaviour: an empty colourCode is treated as no colour (ambiguity)", () => {
    const s = sheet(bom, "");
    expect(s.lines.map((l) => l.materialId)).toEqual(["a"]);
    expect(s.flags).toEqual([PICK]);
  });

  it("does not mutate the tech pack BOM", () => {
    const b = [line("a"), line("b", "red")];
    const snapshot = structuredClone(b);
    sheet(b, "red");
    sheet(b);
    expect(b).toEqual(snapshot);
  });
});

describe("AC5 old stored tech packs", () => {
  const stored = {
    id: "tp1",
    createdAt: "t",
    updatedAt: "t",
    number: "TP-000001",
    styleId: "st1",
    version: 1,
    status: "approved",
    constructionNotes: "",
    changeNote: "",
    poms: [],
    bom: [
      { materialId: "a", qtyPerGarment: 2, uom: "m" },
      { materialId: "b", qtyPerGarment: 1, uom: "m" },
    ],
    cmtRate: 100,
    currency: "INR",
    attachments: [],
    history: [],
  };

  it("parses without adding a colourCode key", () => {
    const r = TechPackSchema.safeParse(stored);
    expect(r.success).toBe(true);
    if (r.success) {
      expect(r.data.bom).toEqual(stored.bom);
      for (const b of r.data.bom) expect(b).not.toHaveProperty("colourCode");
      expect(validateContent(r.data)).toBeNull();
    }
  });

  it("costs exactly as before, with no flag, with or without a colour picked", () => {
    const without = sheet(stored.bom);
    expect(without.lines.map((l) => [l.materialId, l.amount])).toEqual([["a", 20], ["b", 5]]);
    expect(without.totals).toMatchObject({ materials: 25, perGarment: 125 });
    expect(without.flags).toEqual([]);
    expect(sheet(stored.bom, "red")).toEqual(without);
  });
});
