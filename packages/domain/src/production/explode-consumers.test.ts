import { describe, expect, it } from "vitest";

import type { FxRate, Material } from "../masters";
import type { PriceListEntry } from "../procurement/price-list";
import type { BomLine } from "./bom";
import { consumptionPlan } from "./close-out";
import { costSheet } from "./costing";

const mat = (id: string, p: Partial<Material> = {}) => ({ id, name: `M-${id}`, uom: "m", kind: "fabric", ...p }) as Material;
const line = (materialId: string, qtyPerGarment: number, extra: Partial<BomLine> = {}): BomLine => ({
  materialId,
  qtyPerGarment,
  uom: "m",
  ...extra,
});
const pl = (materialId: string, rate: number) =>
  ({ id: `p-${materialId}`, materialId, supplierId: "s", rate, currency: "INR", validFrom: "2026-01-01" }) as PriceListEntry;
const fx: FxRate[] = [];
const base = { fxRates: fx, style: { cost: 0, mrp: 0 }, date: "2026-06-01" };
const tp = (bom: BomLine[]) => ({ bom, cmtRate: 0, currency: "INR" });

const panel = mat("panel", { kind: "semi-finished", bom: [line("cloth", 0.5, { shrinkagePct: 10 }), line("ink", 0.1)] });
const mats = [panel, mat("cloth"), mat("ink"), mat("body")];
const prices = [pl("cloth", 100), pl("ink", 10), pl("body", 20)];

describe("costSheet with a multi-level BOM", () => {
  it("costs leaves only, no panel line", () => {
    const s = costSheet({ ...base, techPack: tp([line("body", 1), line("panel", 2)]), materials: mats, priceLists: prices });
    expect(s.lines.map((l) => [l.materialId, l.qty, l.amount])).toEqual([
      ["body", 1, 20],
      ["cloth", 1.1, 110],
      ["ink", 0.2, 2],
    ]);
    expect(s.totals.materials).toBe(132);
    expect(s.flags).toEqual([]);
  });

  it("applies shrinkage on a costed leaf", () => {
    const s = costSheet({ ...base, techPack: tp([line("body", 1, { shrinkagePct: 5 })]), materials: mats, priceLists: prices });
    expect(s.lines[0]).toMatchObject({ qty: 1.05, amount: 21 });
  });

  it("flags a cycle and costs nothing below it", () => {
    const a = mat("a", { kind: "semi-finished", bom: [line("a", 1)] });
    const s = costSheet({ ...base, techPack: tp([line("a", 1), line("body", 1)]), materials: [a, mat("body")], priceLists: prices });
    expect(s.lines.map((l) => l.materialId)).toEqual(["body"]);
    expect(s.flags.some((f) => f.includes("made from itself"))).toBe(true);
  });

  it("names a leaf with no rate", () => {
    const s = costSheet({ ...base, techPack: tp([line("panel", 1)]), materials: mats, priceLists: [pl("cloth", 100)] });
    expect(s.flags).toEqual(["No rate for M-ink"]);
    expect(s.totals.materials).toBe(55);
  });

  it("flags a colour-specific line at any level when no colour is given", () => {
    const deep = mat("deep", { kind: "semi-finished", bom: [line("cloth", 1, { colourCode: "red" })] });
    const s = costSheet({ ...base, techPack: tp([line("body", 1), line("deep", 1)]), materials: [deep, ...mats], priceLists: prices });
    expect(s.flags).toContain("Some lines are colour-specific; pick a colour");
    expect(s.lines.map((l) => l.materialId)).toEqual(["body"]);
    const c = costSheet({ ...base, techPack: tp([line("deep", 1)]), materials: [deep, ...mats], priceLists: prices, colourCode: "red" });
    expect(c.lines.map((l) => l.materialId)).toEqual(["cloth"]);
    expect(c.flags).toEqual([]);
  });
});

describe("consumptionPlan with a multi-level BOM", () => {
  const input = (receivedGood: number, materials?: readonly Material[]) => ({
    order: { colourCode: "red" },
    techPack: { bom: [line("body", 1), line("panel", 1)] },
    receivedGood,
    issuedByMaterial: { cloth: 100 },
    fabricBy: "enzi" as const,
    materials,
  });

  it("plans raw materials with shrinkage; issued and consumed work as before", () => {
    const rows = consumptionPlan(input(100, mats));
    expect(rows.map((r) => [r.materialId, r.planned])).toEqual([
      ["body", 100],
      ["cloth", 55],
      ["ink", 10],
    ]);
    expect(rows[1]).toMatchObject({ issued: 100, consumed: 55, leftover: 45, variancePct: 0 });
  });

  it("plans 0 for 0 received, with no variance", () => {
    const rows = consumptionPlan(input(0, mats));
    expect(rows.every((r) => r.planned === 0 && r.variancePct === null)).toBe(true);
  });

  it("without materials every line is a raw material", () => {
    expect(consumptionPlan(input(10)).map((r) => [r.materialId, r.planned])).toEqual([
      ["body", 10],
      ["panel", 10],
    ]);
  });
});
