import { describe, expect, it } from "vitest";
import type { FxRate, Material } from "../masters";
import type { PriceListEntry } from "../procurement/price-list";
import { costSheet } from "./costing";

const mat = (id: string, p: Partial<Material> = {}) => ({ id, name: `M-${id}`, uom: "m", ...p }) as Material;
const pl = (id: string, materialId: string, supplierId: string, rate: number, validFrom: string, currency = "INR") =>
  ({ id, materialId, supplierId, rate, currency, validFrom }) as PriceListEntry;
const fx = [{ id: "f", date: "2026-01-01", from: "USD", to: "INR", rate: 80 }] as FxRate[];
const tp = (bom: { materialId: string; qtyPerGarment: number }[], extra = {}) => ({
  bom: bom.map((b) => ({ ...b, uom: "m" })),
  cmtRate: 100,
  currency: "INR",
  ...extra,
});
const style = { cost: 400, mrp: 1000 };
const date = "2026-06-01";

describe("costSheet", () => {
  it("uses the preferred supplier's agreed rate, else the newest entry, else flags", () => {
    const s = costSheet({
      techPack: tp([{ materialId: "a", qtyPerGarment: 2 }, { materialId: "b", qtyPerGarment: 1 }, { materialId: "c", qtyPerGarment: 1 }], { targetCost: 300 }),
      materials: [mat("a", { preferredSupplierId: "s1" }), mat("b"), mat("c")],
      priceLists: [pl("1", "a", "s1", 50, "2026-01-01"), pl("2", "a", "s2", 10, "2026-03-01"), pl("3", "b", "s2", 20, "2026-01-01"), pl("4", "b", "s3", 30, "2026-02-01")],
      fxRates: fx,
      style,
      date,
    });
    expect(s.lines.map((l) => [l.rateSource, l.rate, l.amount])).toEqual([["agreed", 50, 100], ["latest", 30, 30], ["none", null, null]]);
    expect(s.totals).toMatchObject({ materials: 130, cmt: 100, perGarment: 230, gapToTarget: -70, gapToStyleCost: -170, pctOfMrp: 23 });
    expect(s.flags).toEqual(["No rate for M-c"]);
  });

  it("ignores future-dated entries in the latest fallback but keeps expired ones", () => {
    const s = costSheet({
      techPack: tp([{ materialId: "a", qtyPerGarment: 1 }, { materialId: "b", qtyPerGarment: 1 }]),
      materials: [mat("a"), mat("b")],
      priceLists: [pl("1", "a", "s", 10, "2026-01-01"), pl("2", "a", "s", 99, "2026-09-01"), { ...pl("3", "b", "s", 7, "2025-01-01"), validTo: "2025-12-31" }],
      fxRates: fx,
      style,
      date,
    });
    expect(s.lines.map((l) => [l.rateSource, l.rate])).toEqual([["latest", 10], ["latest", 7]]);
  });

  it("converts foreign rates and flags missing FX, including for CMT", () => {
    const s = costSheet({
      techPack: tp([{ materialId: "a", qtyPerGarment: 1 }, { materialId: "b", qtyPerGarment: 1 }], { currency: "EUR" }),
      materials: [mat("a"), mat("b")],
      priceLists: [pl("1", "a", "s", 1.5, "2026-01-01", "USD"), pl("2", "b", "s", 2, "2026-01-01", "GBP")],
      fxRates: fx,
      style: { cost: 400, mrp: 0 },
      date,
    });
    expect(s.lines[0]).toMatchObject({ rate: 120, amount: 120, currency: "USD" });
    expect(s.lines[1]).toMatchObject({ rate: null, amount: null });
    expect(s.totals).toMatchObject({ materials: 120, cmt: 0, perGarment: 120, gapToTarget: null, pctOfMrp: null });
    expect(s.flags).toEqual(["No FX for GBP (M-b)", "No FX for EUR (cut-make-trim)"]);
  });

  it("gives CMT only for an empty BOM", () => {
    const s = costSheet({ techPack: tp([], { currency: "USD", cmtRate: 1.25 }), materials: [], priceLists: [], fxRates: fx, style, date });
    expect(s.lines).toEqual([]);
    expect(s.totals).toMatchObject({ materials: 0, cmt: 100, perGarment: 100 });
  });

  it("costs one colour's BOM, or uncoloured lines with a flag when no colour is picked", () => {
    const bom = [
      { materialId: "a", qtyPerGarment: 1, uom: "m" },
      { materialId: "b", qtyPerGarment: 1, uom: "m", colourCode: "red" },
      { materialId: "b", qtyPerGarment: 2, uom: "m", colourCode: "blue" },
    ];
    const input = { techPack: { bom, cmtRate: 0, currency: "INR" }, materials: [mat("a"), mat("b")], priceLists: [pl("1", "a", "s", 10, "2026-01-01"), pl("2", "b", "s", 5, "2026-01-01")], fxRates: fx, style, date };
    const red = costSheet({ ...input, colourCode: "red" });
    expect(red.totals.materials).toBe(15);
    expect(red.flags).toEqual([]);
    expect(costSheet({ ...input, colourCode: "blue" }).totals.materials).toBe(20);
    const none = costSheet(input);
    expect(none.lines.map((l) => l.materialId)).toEqual(["a"]);
    expect(none.flags).toEqual(["Some lines are colour-specific; pick a colour"]);
  });
});
