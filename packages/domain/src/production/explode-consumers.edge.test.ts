import { describe, expect, it } from "vitest";

import type { FxRate, Material } from "../masters";
import type { PriceListEntry } from "../procurement/price-list";
import { round2 } from "../procurement/purchase-order";
import { explodeBom, explodeBomRaw, type BomLine } from "./bom";
import { consumptionPlan, type ConsumptionPlanInput, type ConsumptionRow } from "./close-out";
import { costSheet, type CostSheet } from "./costing";

// E16.5 edge cases: cost sheet and consumption plan over explodeBom (R3, R5, §2.6 item 3, ADR-070).

const mat = (id: string, p: Partial<Material> = {}) => ({ id, name: `M-${id}`, uom: "m", kind: "fabric", ...p }) as Material;
const semi = (id: string, bom: BomLine[]) => mat(id, { kind: "semi-finished", bom });
const line = (materialId: string, qtyPerGarment: number, extra: Partial<BomLine> = {}): BomLine => ({
  materialId,
  qtyPerGarment,
  uom: "m",
  ...extra,
});
const pl = (materialId: string, rate: number, extra: Partial<PriceListEntry> = {}) =>
  ({ id: `p-${materialId}`, materialId, supplierId: "s", rate, currency: "INR", validFrom: "2026-01-01", ...extra }) as PriceListEntry;
const fxr = (from: string, rate: number) => ({ id: `fx-${from}`, from, to: "INR", rate, date: "2026-01-01" }) as FxRate;
const DATE = "2026-06-01";
const tp = (bom: BomLine[], extra: { cmtRate?: number; currency?: string; targetCost?: number } = {}) => ({
  bom,
  cmtRate: 0,
  currency: "INR",
  ...extra,
});
const PICK = "Some lines are colour-specific; pick a colour";

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    Object.freeze(o);
    for (const v of Object.values(o)) deepFreeze(v);
  }
  return o;
}

// the cost sheet's own rounding, so the hand-computed reference matches the old code exactly
const r2 = round2;
const r3 = (x: number) => Math.round(x * 1000) / 1000;

// ---------- flat BOM: identical to the pre-E16.5 behaviour ----------

// Seeded-style flat tech pack: 4-dp quantities, a trim listed twice in two colours, no shrinkage, no semi-finished.
const flatBom: BomLine[] = [
  line("fab", 1.2345),
  line("lin", 0.35),
  { materialId: "btn", qtyPerGarment: 4, uom: "pcs", colourCode: "ember" },
  { materialId: "btn", qtyPerGarment: 6, uom: "pcs", colourCode: "slate" },
  line("thr", 0.0125, { uom: "cone" }),
];
const flatMats = [mat("fab"), mat("lin"), mat("btn", { kind: "trim", uom: "pcs" }), mat("thr", { kind: "trim" })];
const flatPrices = [pl("fab", 210), pl("lin", 80.5), pl("btn", 2.25), pl("thr", 45)];

describe("flat BOM gives the same output as before (R5, AC3)", () => {
  it("costSheet with a colour: same lines, qty as entered (4 dp kept), same totals", () => {
    const s = costSheet({
      techPack: tp(flatBom, { cmtRate: 120, targetCost: 500 }),
      materials: flatMats,
      priceLists: flatPrices,
      fxRates: [],
      style: { cost: 450, mrp: 1299 },
      date: DATE,
      colourCode: "ember",
    });
    // Old code: bomFor(ember) = fab, lin, btn(ember), thr; qty = qtyPerGarment; amount = round2(rate * qtyPerGarment).
    const expected: CostSheet = {
      lines: [
        { materialId: "fab", name: "M-fab", qty: 1.2345, uom: "m", rate: 210, rateSource: "latest", currency: "INR", amount: r2(210 * 1.2345) },
        { materialId: "lin", name: "M-lin", qty: 0.35, uom: "m", rate: 80.5, rateSource: "latest", currency: "INR", amount: r2(80.5 * 0.35) },
        { materialId: "btn", name: "M-btn", qty: 4, uom: "pcs", rate: 2.25, rateSource: "latest", currency: "INR", amount: 9 },
        { materialId: "thr", name: "M-thr", qty: 0.0125, uom: "cone", rate: 45, rateSource: "latest", currency: "INR", amount: r2(45 * 0.0125) },
      ],
      totals: { materials: 0, cmt: 120, perGarment: 0, gapToTarget: 0, gapToStyleCost: 0, pctOfMrp: 0 },
      flags: [],
    };
    const materials = r2(expected.lines.reduce((t, l) => t + (l.amount ?? 0), 0));
    const perGarment = r2(materials + 120);
    expected.totals = {
      materials,
      cmt: 120,
      perGarment,
      gapToTarget: r2(perGarment - 500),
      gapToStyleCost: r2(perGarment - 450),
      pctOfMrp: Math.round((perGarment / 1299) * 1000) / 10,
    };
    expect(s).toEqual(expected);
  });

  it("costSheet with the other colour picks that colour's line of the twice-listed material", () => {
    const s = costSheet({ techPack: tp(flatBom), materials: flatMats, priceLists: flatPrices, fxRates: [], style: { cost: 0, mrp: 0 }, date: DATE, colourCode: "slate" });
    expect(s.lines.map((l) => [l.materialId, l.qty])).toEqual([
      ["fab", 1.2345],
      ["lin", 0.35],
      ["btn", 6],
      ["thr", 0.0125],
    ]);
  });

  it("costSheet without a colour: uncoloured lines only and the pick-a-colour flag, as before", () => {
    const s = costSheet({ techPack: tp(flatBom), materials: flatMats, priceLists: flatPrices, fxRates: [], style: { cost: 0, mrp: 0 }, date: DATE });
    expect(s.lines.map((l) => [l.materialId, l.qty, l.amount])).toEqual([
      ["fab", 1.2345, r2(210 * 1.2345)],
      ["lin", 0.35, r2(80.5 * 0.35)],
      ["thr", 0.0125, r2(45 * 0.0125)],
    ]);
    expect(s.flags).toEqual([PICK]);
  });

  it("costSheet for a colour no line names: uncoloured lines only and no flag", () => {
    const s = costSheet({ techPack: tp(flatBom), materials: flatMats, priceLists: flatPrices, fxRates: [], style: { cost: 0, mrp: 0 }, date: DATE, colourCode: "navy" });
    expect(s.lines.map((l) => l.materialId)).toEqual(["fab", "lin", "thr"]);
    expect(s.flags).toEqual([]);
  });

  it("costSheet on an empty BOM: no lines, totals are CMT only", () => {
    const s = costSheet({ techPack: tp([], { cmtRate: 50 }), materials: [], priceLists: [], fxRates: [], style: { cost: 0, mrp: 0 }, date: DATE });
    expect(s.lines).toEqual([]);
    expect(s.totals).toMatchObject({ materials: 0, cmt: 50, perGarment: 50 });
    expect(s.flags).toEqual([]);
  });

  const flatPlan = (over: Partial<ConsumptionPlanInput> = {}): ConsumptionPlanInput => ({
    order: { colourCode: "ember" },
    techPack: { bom: flatBom },
    receivedGood: 97,
    issuedByMaterial: { fab: 130, lin: 30, btn: 400, thr: 1.21249 },
    fabricBy: "enzi",
    consumedByMaterial: { lin: 33.95 },
    ...over,
  });

  it("consumptionPlan: same rows as before for an ENZI-fabric order, with and without materials", () => {
    // Old code: planned = round3(qtyPerGarment * receivedGood); issued = round3(issued); consumed = entered ?? min(planned, issued).
    const expected: ConsumptionRow[] = [
      { materialId: "fab", uom: "m", planned: r3(1.2345 * 97), issued: 130, consumed: r3(1.2345 * 97), leftover: r3(130 - r3(1.2345 * 97)), variancePct: 0, supplier: "enzi" },
      { materialId: "lin", uom: "m", planned: 33.95, issued: 30, consumed: 33.95, leftover: -3.95, variancePct: 0, supplier: "enzi" },
      { materialId: "btn", uom: "pcs", planned: 388, issued: 400, consumed: 388, leftover: 12, variancePct: 0, supplier: "enzi" },
      { materialId: "thr", uom: "cone", planned: r3(0.0125 * 97), issued: 1.212, consumed: 1.212, leftover: 0, variancePct: Math.round(((1.212 - 1.213) / 1.213) * 1000) / 10, supplier: "enzi" },
    ];
    expect(r3(0.0125 * 97)).toBe(1.213);
    expect(consumptionPlan(flatPlan())).toEqual(expected);
    expect(consumptionPlan(flatPlan({ materials: flatMats }))).toEqual(expected);
  });

  it("consumptionPlan: factory fabric row unchanged (issued 0, consumed = planned, supplier factory)", () => {
    const rows = consumptionPlan(flatPlan({ fabricBy: "factory", fabricIds: ["fab"], order: { colourCode: "slate" } }));
    expect(rows[0]).toEqual({ materialId: "fab", uom: "m", planned: r3(1.2345 * 97), issued: 0, consumed: r3(1.2345 * 97), leftover: 0, variancePct: 0, supplier: "factory" });
    expect(rows.map((r) => [r.materialId, r.planned])).toEqual([
      ["fab", r3(1.2345 * 97)],
      ["lin", 33.95],
      ["btn", 582],
      ["thr", 1.213],
    ]);
  });

  it("consumptionPlan: empty BOM gives no rows", () => {
    expect(consumptionPlan(flatPlan({ techPack: { bom: [] } }))).toEqual([]);
  });
});

// ---------- two-level data shared by the cost sheet and plan tests ----------

const panel = semi("panel", [line("cloth", 0.5, { shrinkagePct: 10 }), line("ink", 0.1)]);
const mats = [panel, mat("cloth"), mat("ink", { kind: "trim" }), mat("body")];
const prices = [pl("cloth", 100), pl("ink", 10), pl("body", 20)];
const sheet = (bom: BomLine[], over: Partial<Parameters<typeof costSheet>[0]> = {}) =>
  costSheet({ techPack: tp(bom), materials: mats, priceLists: prices, fxRates: [], style: { cost: 0, mrp: 0 }, date: DATE, ...over });

describe("costSheet over the explode (AC1, AC4)", () => {
  it("totals, CMT, gaps and % of MRP with shrinkage at two levels", () => {
    const s = costSheet({
      techPack: tp([line("body", 1, { shrinkagePct: 5 }), line("panel", 2, { shrinkagePct: 50 })], { cmtRate: 100, targetCost: 300 }),
      materials: mats,
      priceLists: prices,
      fxRates: [],
      style: { cost: 200, mrp: 800 },
      date: DATE,
    });
    // body 1.05 × 20 = 21; cloth 2 × 1.5 × 0.5 × 1.1 = 1.65 × 100 = 165; ink 2 × 1.5 × 0.1 = 0.3 × 10 = 3.
    expect(s.lines.map((l) => [l.materialId, l.rate, l.amount])).toEqual([
      ["body", 20, 21],
      ["cloth", 100, 165],
      ["ink", 10, 3],
    ]);
    expect(s.lines[0].qty).toBeCloseTo(1.05, 10);
    expect(s.lines[1].qty).toBeCloseTo(1.65, 10);
    expect(s.lines[2].qty).toBeCloseTo(0.3, 10);
    expect(s.totals).toEqual({ materials: 189, cmt: 100, perGarment: 289, gapToTarget: -11, gapToStyleCost: 89, pctOfMrp: 36.1 });
    expect(s.flags).toEqual([]);
  });

  it("sums the raw shares of a leaf under two panels without rounding: 0.0008, amount = round2(rate × raw)", () => {
    const p1 = semi("p1", [line("cloth", 0.0004)]);
    const p2 = semi("p2", [line("cloth", 0.0004)]);
    const s = sheet([line("p1", 1), line("p2", 1)], { materials: [p1, p2, mat("cloth")] });
    expect(s.lines).toHaveLength(1);
    expect(s.lines[0].materialId).toBe("cloth");
    expect(s.lines[0].qty).toBeCloseTo(0.0008, 12);
    expect(s.lines[0].amount).toBe(0.08);
    expect(s.totals.materials).toBe(0.08);
  });

  it("shrinkage compounds without rounding between levels", () => {
    const p = semi("p", [line("cloth", 0.3333, { shrinkagePct: 10 })]);
    // 3 × 0.3333 × 1.1 = 1.09989, costed raw: round2(100 × 1.09989) = 109.99
    const s = sheet([line("p", 3)], { materials: [p, mat("cloth")] });
    expect(s.lines[0].qty).toBeCloseTo(1.09989, 10);
    expect(s.lines[0].amount).toBe(109.99);
    expect(s.totals.materials).toBe(109.99);
  });

  it("sums a leaf used directly and under a panel into one line, in first-appearance order", () => {
    const s = sheet([line("ink", 0.05), line("body", 1), line("panel", 1)]);
    expect(s.lines.map((l) => [l.materialId, l.amount])).toEqual([
      ["ink", 1.5],
      ["body", 20],
      ["cloth", 55],
    ]);
    expect(s.lines[0].qty).toBeCloseTo(0.15, 10);
    expect(s.lines[1].qty).toBe(1);
    expect(s.lines[2].qty).toBeCloseTo(0.55, 10);
    expect(s.totals.materials).toBe(76.5);
  });

  it("converts the currency per leaf: a deep USD leaf, a deep EUR leaf with no FX, a direct INR leaf", () => {
    const s = sheet([line("body", 1), line("panel", 1)], {
      priceLists: [pl("cloth", 1.5, { currency: "USD" }), pl("ink", 2, { currency: "EUR" }), pl("body", 20)],
      fxRates: [fxr("USD", 80)],
    });
    expect(s.lines).toEqual([
      { materialId: "body", name: "M-body", qty: 1, uom: "m", rate: 20, rateSource: "latest", currency: "INR", amount: 20 },
      { materialId: "cloth", name: "M-cloth", qty: 0.55, uom: "m", rate: 120, rateSource: "latest", currency: "USD", amount: 66 },
      { materialId: "ink", name: "M-ink", qty: 0.1, uom: "m", rate: null, rateSource: "latest", currency: "EUR", amount: null },
    ]);
    expect(s.flags).toEqual(["No FX for EUR (M-ink)"]);
    expect(s.totals.materials).toBe(86);
  });

  it("uses the preferred supplier's agreed rate for a leaf under a panel", () => {
    const ink = mat("ink", { kind: "trim", preferredSupplierId: "s1" });
    const s = sheet([line("panel", 1)], {
      materials: [panel, mat("cloth"), ink],
      priceLists: [pl("cloth", 100), pl("ink", 12, { id: "a", supplierId: "s1" }), pl("ink", 99, { id: "z", supplierId: "s2", validFrom: "2026-05-01" })],
    });
    expect(s.lines[1]).toMatchObject({ materialId: "ink", rate: 12, rateSource: "agreed", amount: 1.2 });
  });

  it("does not cost the semi-finished item itself even when it has its own price", () => {
    const s = sheet([line("panel", 1)], { priceLists: [...prices, pl("panel", 1000)] });
    expect(s.lines.map((l) => l.materialId)).toEqual(["cloth", "ink"]);
    expect(s.totals.materials).toBe(56);
  });

  it("an unknown leaf id under a panel is a line named by its id and flagged for its missing rate", () => {
    const p = semi("p", [line("ghost", 2), line("cloth", 1)]);
    const s = sheet([line("p", 1)], { materials: [p, mat("cloth")] });
    expect(s.lines[0]).toEqual({ materialId: "ghost", name: "ghost", qty: 2, uom: "m", rate: null, rateSource: "none", currency: "INR", amount: null });
    expect(s.flags).toEqual(["No rate for ghost"]);
    expect(s.totals.materials).toBe(100);
  });

  it("an unknown id with a price is costed under its id", () => {
    const s = sheet([line("ghost", 2)], { materials: [], priceLists: [pl("ghost", 5)] });
    expect(s.lines[0]).toMatchObject({ materialId: "ghost", name: "ghost", qty: 2, amount: 10 });
    expect(s.flags).toEqual([]);
  });

  describe("pick-a-colour flag", () => {
    const deep2 = semi("deep2", [line("cloth", 1, { colourCode: "red" }), line("ink", 1, { colourCode: "red" })]);
    const deep1 = semi("deep1", [line("deep2", 1), line("ink", 0.5, { colourCode: "blue" })]);
    const all = [deep1, deep2, mat("cloth"), mat("ink"), mat("body")];

    it("appears once for coloured lines at levels 1, 2 and 3", () => {
      const s = sheet([line("body", 1), line("cloth", 1, { colourCode: "red" }), line("deep1", 1)], { materials: all });
      expect(s.flags.filter((f) => f === PICK)).toHaveLength(1);
      expect(s.lines.map((l) => l.materialId)).toEqual(["body"]);
    });

    it("appears for a coloured line only at level 3", () => {
      const s = sheet([line("body", 1), line("deep1", 1)], { materials: [semi("deep1", [line("deep2", 1)]), deep2, mat("cloth"), mat("ink"), mat("body")] });
      expect(s.flags).toEqual([PICK]);
    });

    it("does not appear when a colour is given, whatever the depth", () => {
      const s = sheet([line("body", 1), line("deep1", 1)], { materials: all, colourCode: "red" });
      expect(s.flags).toEqual([]);
      expect(s.lines.map((l) => [l.materialId, l.qty])).toEqual([
        ["body", 1],
        ["cloth", 1],
        ["ink", 1],
      ]);
    });

    it("does not appear when no line at any level is coloured", () => {
      expect(sheet([line("body", 1), line("panel", 1)]).flags).toEqual([]);
    });

    it("ignores a coloured line inside the bom of a material that is not semi-finished", () => {
      const odd = mat("odd", { bom: [line("cloth", 1, { colourCode: "red" })] });
      const s = sheet([line("odd", 1), line("body", 1)], { materials: [odd, mat("body"), mat("cloth")] });
      expect(s.flags).not.toContain(PICK);
    });

    it("terminates on a cycle and still flags a coloured line found inside it", () => {
      const a = semi("a", [line("b", 1)]);
      const b = semi("b", [line("a", 1), line("cloth", 1, { colourCode: "red" })]);
      const s = sheet([line("a", 1)], { materials: [a, b, mat("cloth")] });
      expect(s.flags.filter((f) => f === PICK)).toHaveLength(1);
      expect(s.flags.filter((f) => f.includes("made from itself"))).toHaveLength(1);
    });

    it("terminates on a cycle with no coloured line and gives no pick-a-colour flag", () => {
      const a = semi("a", [line("b", 1)]);
      const b = semi("b", [line("a", 1)]);
      const s = sheet([line("a", 1), line("body", 1)], { materials: [a, b, mat("body")] });
      expect(s.flags).toEqual(["M-a is made from itself (M-a → M-b → M-a)."]);
      expect(s.lines.map((l) => l.materialId)).toEqual(["body"]);
    });
  });

  describe("explode problem as a flag (§2.6 item 3)", () => {
    it("is flagged exactly once when the same bad item is used twice, and siblings are still costed", () => {
      const empty = semi("empty", []);
      const s = sheet([line("empty", 1), line("body", 1), line("empty", 2, { colourCode: "red" })], {
        materials: [empty, mat("body")],
        colourCode: "red",
      });
      expect(s.flags).toEqual(["M-empty has no materials list yet."]);
      expect(s.lines.map((l) => [l.materialId, l.qty])).toEqual([["body", 1]]);
      expect(s.totals.materials).toBe(20);
    });

    it("flags only the first of two different problems, before any rate flags", () => {
      const cyc = semi("cyc", [line("cyc", 1)]);
      const empty = semi("empty", []);
      const s = sheet([line("cyc", 1), line("empty", 1), line("nopr", 1)], { materials: [cyc, empty, mat("nopr")] });
      expect(s.flags).toEqual(["M-cyc is made from itself (M-cyc → M-cyc).", "No rate for M-nopr"]);
      expect(s.flags.filter((f) => f.includes("no materials list"))).toEqual([]);
    });

    it("skips only the bad branch: good leaves inside the same panel are kept", () => {
      const sub = semi("sub", []);
      const p = semi("p", [line("cloth", 1), line("sub", 1), line("ink", 1)]);
      const s = sheet([line("p", 1)], { materials: [p, sub, mat("cloth"), mat("ink")] });
      expect(s.lines.map((l) => l.materialId)).toEqual(["cloth", "ink"]);
      expect(s.flags).toEqual(["M-sub has no materials list yet."]);
    });

    it("a non-semi-finished leaf carrying a bom is flagged and not costed", () => {
      const odd = mat("odd", { bom: [line("cloth", 1)] });
      const s = sheet([line("odd", 1), line("body", 1)], { materials: [odd, mat("body"), mat("cloth")], priceLists: [...prices, pl("odd", 5)] });
      expect(s.flags).toEqual(["Only semi-finished items have their own materials list."]);
      expect(s.lines.map((l) => l.materialId)).toEqual(["body"]);
    });

    it("a problem in a branch of another colour is not flagged", () => {
      const empty = semi("empty", []);
      const s = sheet([line("empty", 1, { colourCode: "blue" }), line("body", 1)], { materials: [empty, mat("body")], colourCode: "red" });
      expect(s.flags).toEqual([]);
    });

    it("too deep a chain is flagged once with the name at level 7", () => {
      const chain = Array.from({ length: 7 }, (_, k) => (k < 6 ? semi(`l${k + 1}`, [line(`l${k + 2}`, 1)]) : mat(`l${k + 1}`)));
      const s = sheet([line("l1", 1), line("body", 1)], { materials: [...chain, mat("body")] });
      expect(s.flags).toEqual(["The materials list is more than 6 levels deep at M-l7."]);
      expect(s.lines.map((l) => l.materialId)).toEqual(["body"]);
    });

    it("six levels deep is fine", () => {
      const chain = Array.from({ length: 6 }, (_, k) => (k < 5 ? semi(`l${k + 1}`, [line(`l${k + 2}`, 2)]) : mat(`l${k + 1}`)));
      const s = sheet([line("l1", 1)], { materials: chain, priceLists: [pl("l6", 1)] });
      expect(s.flags).toEqual([]);
      expect(s.lines).toEqual([expect.objectContaining({ materialId: "l6", qty: 32, amount: 32 })]);
    });
  });
});

describe("consumptionPlan over the explode (AC2, AC4)", () => {
  const plan = (over: Partial<ConsumptionPlanInput> = {}): ConsumptionPlanInput => ({
    order: { colourCode: "red" },
    techPack: { bom: [line("body", 1, { shrinkagePct: 5 }), line("panel", 1)] },
    receivedGood: 100,
    issuedByMaterial: { body: 100, cloth: 60, ink: 10 },
    fabricBy: "enzi",
    materials: mats,
    ...over,
  });

  it("issued, consumed and leftover use the planned qty that includes shrinkage", () => {
    expect(consumptionPlan(plan())).toEqual([
      // planned 105 > issued 100 -> consumed capped at issued
      { materialId: "body", uom: "m", planned: 105, issued: 100, consumed: 100, leftover: 0, variancePct: -4.8, supplier: "enzi" },
      { materialId: "cloth", uom: "m", planned: 55, issued: 60, consumed: 55, leftover: 5, variancePct: 0, supplier: "enzi" },
      { materialId: "ink", uom: "m", planned: 10, issued: 10, consumed: 10, leftover: 0, variancePct: 0, supplier: "enzi" },
    ]);
  });

  it("variance % is against the exploded plan, from entered consumption", () => {
    const rows = consumptionPlan(plan({ consumedByMaterial: { cloth: 60, ink: 9.5, body: 105 } }));
    expect(rows.map((r) => [r.materialId, r.consumed, r.leftover, r.variancePct])).toEqual([
      ["body", 105, -5, 0],
      ["cloth", 60, 0, 9.1],
      ["ink", 9.5, 0.5, -5],
    ]);
  });

  it("an entry for the semi-finished id is ignored (no row for it)", () => {
    const rows = consumptionPlan(plan({ consumedByMaterial: { panel: 3 }, issuedByMaterial: { panel: 50 } }));
    expect(rows.map((r) => r.materialId)).toEqual(["body", "cloth", "ink"]);
    expect(rows.every((r) => r.issued === 0 && r.consumed === 0)).toBe(true);
  });

  it("factory fabric rule holds for a leaf under a panel", () => {
    const rows = consumptionPlan(plan({ fabricBy: "factory", fabricIds: ["cloth"], issuedByMaterial: { cloth: 999 }, consumedByMaterial: { cloth: 1 } }));
    expect(rows[1]).toEqual({ materialId: "cloth", uom: "m", planned: 55, issued: 0, consumed: 55, leftover: 0, variancePct: 0, supplier: "factory" });
    expect(rows.filter((r) => r.supplier === "factory").map((r) => r.materialId)).toEqual(["cloth"]);
  });

  it("naming the semi-finished id as fabric does not make its leaves factory-bought", () => {
    const rows = consumptionPlan(plan({ fabricBy: "factory", fabricIds: ["panel"] }));
    expect(rows.every((r) => r.supplier === "enzi")).toBe(true);
  });

  it("fabric ids are ignored when ENZI buys the fabric", () => {
    const rows = consumptionPlan(plan({ fabricIds: ["cloth"] }));
    expect(rows[1]).toMatchObject({ supplier: "enzi", issued: 60 });
  });

  it("a semi-finished material never appears as a row, at any depth", () => {
    const inner = semi("inner", [line("ink", 2)]);
    const outer = semi("outer", [line("inner", 1), line("cloth", 1)]);
    const rows = consumptionPlan(plan({ techPack: { bom: [line("outer", 2), line("panel", 1)] }, materials: [outer, inner, ...mats], receivedGood: 10 }));
    expect(rows.map((r) => [r.materialId, r.planned])).toEqual([
      ["ink", 41],
      ["cloth", 25.5],
    ]);
  });

  it("follows the order's colour at every level", () => {
    const p = semi("p", [line("cloth", 1, { colourCode: "red" }), line("ink", 1, { colourCode: "blue" })]);
    const rows = consumptionPlan(plan({ techPack: { bom: [line("p", 1)] }, materials: [p, mat("cloth"), mat("ink")], receivedGood: 4 }));
    expect(rows.map((r) => [r.materialId, r.planned])).toEqual([["cloth", 4]]);
  });

  it("a bad branch is left out of the rows; the rest is planned", () => {
    const empty = semi("empty", []);
    const rows = consumptionPlan(plan({ techPack: { bom: [line("empty", 1), line("body", 1)] }, materials: [empty, mat("body")] }));
    expect(rows.map((r) => [r.materialId, r.planned])).toEqual([["body", 100]]);
  });

  describe("without materials (pinned: every line is a raw material)", () => {
    it("a semi-finished line is one row with its own qty × shrinkage × received", () => {
      const rows = consumptionPlan(plan({ materials: undefined, techPack: { bom: [line("panel", 2, { shrinkagePct: 10 })] }, issuedByMaterial: { panel: 300 } }));
      expect(rows).toEqual([{ materialId: "panel", uom: "m", planned: 220, issued: 300, consumed: 220, leftover: 80, variancePct: 0, supplier: "enzi" }]);
    });

    it("a self-referencing id is not a problem and gives a row", () => {
      const rows = consumptionPlan(plan({ materials: undefined, techPack: { bom: [line("cyc", 1)] } }));
      expect(rows.map((r) => [r.materialId, r.planned])).toEqual([["cyc", 100]]);
    });

    it("an empty materials list behaves the same as none", () => {
      const bom = [line("panel", 1), line("body", 1)];
      expect(consumptionPlan(plan({ materials: [], techPack: { bom } }))).toEqual(consumptionPlan(plan({ materials: undefined, techPack: { bom } })));
    });
  });

  describe("received good", () => {
    it("0 received: every row planned 0, variance null, nothing consumed, issued stock is all leftover", () => {
      expect(consumptionPlan(plan({ receivedGood: 0 }))).toEqual([
        { materialId: "body", uom: "m", planned: 0, issued: 100, consumed: 0, leftover: 100, variancePct: null, supplier: "enzi" },
        { materialId: "cloth", uom: "m", planned: 0, issued: 60, consumed: 0, leftover: 60, variancePct: null, supplier: "enzi" },
        { materialId: "ink", uom: "m", planned: 0, issued: 10, consumed: 0, leftover: 10, variancePct: null, supplier: "enzi" },
      ]);
    });

    it("0 received with entered consumption: variance stays null", () => {
      const rows = consumptionPlan(plan({ receivedGood: 0, consumedByMaterial: { cloth: 2 } }));
      expect(rows[1]).toMatchObject({ planned: 0, consumed: 2, leftover: 58, variancePct: null });
    });

    it("a fraction received scales every leaf, rounded once to 3 dp", () => {
      const rows = consumptionPlan(plan({ receivedGood: 0.5 }));
      // body 0.5 × 1.05 = 0.525; cloth 0.5 × 0.5 × 1.1 = 0.275; ink 0.5 × 0.1 = 0.05
      expect(rows.map((r) => [r.materialId, r.planned, r.consumed])).toEqual([
        ["body", 0.525, 0.525],
        ["cloth", 0.275, 0.275],
        ["ink", 0.05, 0.05],
      ]);
    });

    it("a fraction so small the plan rounds to 0 gives planned 0 (not -0) and variance null", () => {
      const rows = consumptionPlan(plan({ receivedGood: 0.0001 }));
      const ink = rows.find((r) => r.materialId === "ink")!;
      expect(Object.is(ink.planned, 0)).toBe(true);
      expect(ink.variancePct).toBeNull();
    });
  });
});

describe("purity: deep-frozen inputs", () => {
  it("costSheet neither throws nor changes frozen inputs", () => {
    const input = {
      techPack: tp([line("body", 1, { shrinkagePct: 5 }), line("panel", 2), line("cloth", 1, { colourCode: "red" })], { cmtRate: 10 }),
      materials: [...mats, semi("empty", [])],
      priceLists: [...prices, pl("ink", 1, { id: "usd", currency: "USD", validFrom: "2026-02-01" })],
      fxRates: [fxr("USD", 80)],
      style: { cost: 100, mrp: 500 },
      date: DATE,
    };
    const before = structuredClone(input);
    deepFreeze(input);
    expect(() => costSheet(input)).not.toThrow();
    expect(() => costSheet({ ...input, colourCode: "red" })).not.toThrow();
    expect(input).toEqual(before);
    expect(costSheet(input)).toEqual(costSheet(structuredClone(before)));
  });

  it("consumptionPlan neither throws nor changes frozen inputs", () => {
    const input: ConsumptionPlanInput = {
      order: { colourCode: "red" },
      techPack: { bom: [line("body", 1, { shrinkagePct: 5 }), line("panel", 1), line("panel", 1)] },
      receivedGood: 10,
      issuedByMaterial: { cloth: 3 },
      fabricBy: "factory",
      fabricIds: ["body"],
      consumedByMaterial: { ink: 1 },
      materials: mats,
    };
    const before = structuredClone(input);
    deepFreeze(input);
    let rows: ConsumptionRow[] = [];
    expect(() => (rows = consumptionPlan(input))).not.toThrow();
    expect(input).toEqual(before);
    expect(rows.map((r) => [r.materialId, r.planned])).toEqual([
      ["body", 10.5],
      ["cloth", 11],
      ["ink", 2],
    ]);
    // the returned rows are fresh objects, safe to change
    rows[0].planned = 0;
    expect(consumptionPlan(input)[0].planned).toBe(10.5);
  });
});

describe("explodeBomRaw (cost sheet ruling: raw per-garment qty)", () => {
  const p1 = semi("p1", [line("cloth", 0.0004, { shrinkagePct: 12.5 }), line("ink", 0.33333)]);
  const p2 = semi("p2", [line("cloth", 0.1234), line("p1", 3)]);
  const all = [p1, p2, mat("cloth"), mat("ink"), mat("body")];
  const bom = [line("body", 1.23456), line("p2", 1.5, { shrinkagePct: 7 }), line("ink", 0.0001, { colourCode: "red" })];

  it("explodeBom equals explodeBomRaw with each qty rounded to 3 dp, for colours and piece counts", () => {
    for (const colour of [undefined, "red"]) {
      for (const pieces of [1, 7, 0.5, 0]) {
        const raw = explodeBomRaw(bom, colour, all, pieces);
        const rounded = explodeBom(bom, colour, all, pieces);
        expect(rounded.problem).toBe(raw.problem);
        expect(rounded.lines).toEqual(
          raw.lines.map((l) => {
            const q = Math.round(l.qty * 1000) / 1000;
            return { ...l, qty: q === 0 ? 0 : q };
          }),
        );
      }
    }
  });

  it("keeps 4+ dp per garment, summing raw shares", () => {
    const raw = explodeBomRaw(bom, "red", all);
    const f = 1.5 * 1.07;
    expect(raw.problem).toBeNull();
    expect(raw.lines.map((l) => l.materialId)).toEqual(["body", "cloth", "ink"]);
    expect(raw.lines[0].qty).toBe(1.23456);
    expect(raw.lines[1].qty).toBeCloseTo(f * 0.1234 + f * 3 * 0.0004 * 1.125, 12);
    expect(raw.lines[2].qty).toBeCloseTo(f * 3 * 0.33333 + 0.0001, 12);
    expect(explodeBom(bom, "red", all).lines[0].qty).toBe(1.235);
  });

  it("folds -0 to 0 and keeps a problem", () => {
    const empty = semi("empty", []);
    const raw = explodeBomRaw([line("body", 1), line("empty", 1)], undefined, [empty, mat("body")], -0);
    expect(Object.is(raw.lines[0].qty, 0)).toBe(true);
    expect(raw.problem).toBe("M-empty has no materials list yet.");
    const r = explodeBom([line("body", 1)], undefined, [mat("body")], -0);
    expect(Object.is(r.lines[0].qty, 0)).toBe(true);
  });
});
