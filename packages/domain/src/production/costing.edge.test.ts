import { describe, expect, it } from "vitest";
import type { FxRate, Material } from "../masters";
import type { PriceListEntry } from "../procurement/price-list";
import { costSheet } from "./costing";

const mat = (id: string, p: Partial<Material> = {}) => ({ id, name: `M-${id}`, uom: "m", ...p }) as Material;
const pl = (id: string, materialId: string, supplierId: string, rate: number, validFrom: string, extra: Partial<PriceListEntry> = {}) =>
  ({ id, materialId, supplierId, rate, currency: "INR", validFrom, ...extra }) as PriceListEntry;
const fxr = (id: string, from: string, to: string, rate: number, date: string) => ({ id, from, to, rate, date }) as FxRate;
const tp = (bom: { materialId: string; qtyPerGarment: number }[], extra: { cmtRate?: number; currency?: string; targetCost?: number } = {}) => ({
  bom: bom.map((b) => ({ ...b, uom: "m" })),
  cmtRate: 100,
  currency: "INR",
  ...extra,
});
const style = { cost: 400, mrp: 1000 };
const date = "2026-06-01";
const one = (materials: Material[], priceLists: PriceListEntry[], fxRates: FxRate[] = [], qty = 1) =>
  costSheet({ techPack: tp([{ materialId: "a", qtyPerGarment: qty }]), materials, priceLists, fxRates, style, date });

describe("costSheet rate choice (AC1)", () => {
  it("preferred supplier's entry expired on date falls to latest, not agreed", () => {
    const s = one([mat("a", { preferredSupplierId: "s1" })], [pl("1", "a", "s1", 50, "2026-01-01", { validTo: "2026-05-31" }), pl("2", "a", "s2", 40, "2025-01-01")]);
    // newest entry overall is still the preferred supplier's expired one (validFrom 2026-01-01)
    expect(s.lines[0]).toMatchObject({ rateSource: "latest", rate: 50, amount: 50 });
    expect(s.flags).toEqual([]);
  });

  it("preferred supplier's entry valid exactly on its last day stays agreed", () => {
    const s = one([mat("a", { preferredSupplierId: "s1" })], [pl("1", "a", "s1", 50, "2026-01-01", { validTo: date }), pl("2", "a", "s2", 40, "2026-05-01")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "agreed", rate: 50 });
  });

  it("preferred supplier's entry starting exactly on date is agreed; starting the day after is not", () => {
    const on = one([mat("a", { preferredSupplierId: "s1" })], [pl("1", "a", "s1", 50, date), pl("2", "a", "s2", 40, "2026-01-01")]);
    expect(on.lines[0]).toMatchObject({ rateSource: "agreed", rate: 50 });
    const after = one([mat("a", { preferredSupplierId: "s1" })], [pl("1", "a", "s1", 50, "2026-06-02"), pl("2", "a", "s2", 40, "2026-01-01")]);
    expect(after.lines[0].rateSource).toBe("latest");
  });

  it("preferred supplier with no entries for the material falls to latest of others", () => {
    const s = one([mat("a", { preferredSupplierId: "ghost" })], [pl("1", "a", "s2", 40, "2026-01-01"), pl("2", "a", "s3", 45, "2026-02-01")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "latest", rate: 45 });
  });

  it("preferred supplier's agreed rate wins over a newer non-preferred entry", () => {
    const s = one([mat("a", { preferredSupplierId: "s1" })], [pl("1", "a", "s1", 50, "2026-01-01"), pl("2", "a", "s2", 10, "2026-05-30")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "agreed", rate: 50 });
  });

  it("same validFrom: id breaks the tie (higher id wins)", () => {
    const s = one([mat("a")], [pl("a1", "a", "s2", 40, "2026-02-01"), pl("b2", "a", "s3", 45, "2026-02-01"), pl("a0", "a", "s4", 1, "2026-01-01")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "latest", rate: 45 });
    const reversed = one([mat("a")], [pl("b2", "a", "s3", 45, "2026-02-01"), pl("a1", "a", "s2", 40, "2026-02-01")]);
    expect(reversed.lines[0].rate).toBe(45);
  });

  it("ignores entries for other materials", () => {
    const s = one([mat("a"), mat("b")], [pl("1", "b", "s1", 999, "2026-05-01"), pl("2", "a", "s1", 12, "2025-01-01")]);
    expect(s.lines[0]).toMatchObject({ rate: 12, rateSource: "latest" });
  });

  it("only other materials priced -> none, flagged, out of total", () => {
    const s = one([mat("a")], [pl("1", "b", "s1", 999, "2026-05-01")]);
    expect(s.lines[0]).toMatchObject({ rate: null, amount: null, rateSource: "none", currency: "INR" });
    expect(s.totals.materials).toBe(0);
    expect(s.flags).toEqual(["No rate for M-a"]);
  });

  it("latest fallback ignores future-dated entries (validFrom after date)", () => {
    const s = one([mat("a")], [pl("1", "a", "s1", 40, "2026-01-01"), pl("2", "a", "s2", 70, "2027-01-01"), pl("3", "a", "s3", 90, "2026-06-02")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "latest", rate: 40 });
  });

  it("an entry starting exactly on date is eligible as latest", () => {
    const s = one([mat("a")], [pl("1", "a", "s1", 40, "2026-01-01"), pl("2", "a", "s2", 55, date)]);
    expect(s.lines[0]).toMatchObject({ rateSource: "latest", rate: 55 });
  });

  it("only future-dated entries -> none, flagged, out of total", () => {
    const s = one([mat("a")], [pl("1", "a", "s1", 70, "2027-01-01")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "none", rate: null, amount: null });
    expect(s.totals.materials).toBe(0);
    expect(s.flags).toEqual(["No rate for M-a"]);
  });

  it("expired entries remain eligible as latest", () => {
    const s = one([mat("a")], [pl("1", "a", "s1", 40, "2025-01-01"), pl("2", "a", "s2", 60, "2026-01-01", { validTo: "2026-03-01" })]);
    expect(s.lines[0]).toMatchObject({ rateSource: "latest", rate: 60 });
  });

  it("preferred entry with minQty is never agreed (no qty passed) but can still be picked as latest", () => {
    const s = one([mat("a", { preferredSupplierId: "s1" })], [pl("1", "a", "s1", 30, "2026-01-01", { minQty: 100 }), pl("2", "a", "s2", 40, "2025-01-01")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "latest", rate: 30 });
  });

  it("preferred entry without minQty is agreed even when a minQty entry is also live", () => {
    const s = one([mat("a", { preferredSupplierId: "s1" })], [pl("1", "a", "s1", 30, "2026-02-01", { minQty: 100 }), pl("2", "a", "s1", 40, "2026-01-01")]);
    expect(s.lines[0]).toMatchObject({ rateSource: "agreed", rate: 40 });
  });

  it("unknown material id in BOM: name falls back to the id; priced by latest if entries exist", () => {
    const priced = one([], [pl("1", "a", "s1", 10, "2026-01-01")]);
    expect(priced.lines[0]).toMatchObject({ materialId: "a", name: "a", rate: 10, rateSource: "latest" });
    const unpriced = one([], []);
    expect(unpriced.lines[0]).toMatchObject({ name: "a", rateSource: "none" });
    expect(unpriced.flags).toEqual(["No rate for a"]);
  });

  it("carries qty and uom from the BOM line, fractional metres", () => {
    const s = one([mat("a")], [pl("1", "a", "s1", 120, "2026-01-01")], [], 1.35);
    expect(s.lines[0]).toMatchObject({ qty: 1.35, uom: "m", amount: 162 });
  });
});

describe("costSheet FX (AC1, AC2)", () => {
  const usd = (rate = 2) => [pl("1", "a", "s1", rate, "2026-01-01", { currency: "USD" })];

  it("uses the latest FX by date among several, regardless of array order", () => {
    const fx = [fxr("f1", "USD", "INR", 80, "2026-01-01"), fxr("f3", "USD", "INR", 84, "2026-05-01"), fxr("f2", "USD", "INR", 82, "2026-03-01")];
    const s = one([mat("a")], usd(), fx);
    expect(s.lines[0]).toMatchObject({ rate: 168, currency: "USD", amount: 168 });
  });

  it("INR needs no FX at all, for lines and CMT", () => {
    const s = one([mat("a")], [pl("1", "a", "s1", 10, "2026-01-01")], []);
    expect(s.lines[0].amount).toBe(10);
    expect(s.totals.cmt).toBe(100);
    expect(s.flags).toEqual([]);
  });

  it("FX for another currency does not satisfy this one", () => {
    const s = one([mat("a")], usd(), [fxr("f", "EUR", "INR", 90, "2026-01-01")]);
    expect(s.lines[0]).toMatchObject({ rate: null, amount: null, rateSource: "latest", currency: "USD" });
    expect(s.totals.materials).toBe(0);
    expect(s.flags).toEqual(["No FX for USD (M-a)"]);
  });

  it("missing FX on an agreed entry keeps rateSource agreed but is left out", () => {
    const s = one([mat("a", { preferredSupplierId: "s1" })], usd(), []);
    expect(s.lines[0]).toMatchObject({ rateSource: "agreed", rate: null, amount: null });
    expect(s.flags).toHaveLength(1);
  });

  it("converts sub-paise foreign rates and rounds the INR rate to paise", () => {
    const s = one([mat("a")], usd(0.333), [fxr("f", "USD", "INR", 83.27, "2026-01-01")]);
    // 0.333 * 83.27 = 27.72891 -> 27.73
    expect(s.lines[0]).toMatchObject({ rate: 27.73, amount: 27.73 });
  });

  it("CMT in USD converts at the latest FX; rounded to paise", () => {
    const s = costSheet({
      techPack: tp([], { currency: "USD", cmtRate: 1.111 }),
      materials: [],
      priceLists: [],
      fxRates: [fxr("f1", "USD", "INR", 80, "2025-01-01"), fxr("f2", "USD", "INR", 83.33, "2026-01-01")],
      style,
      date,
    });
    // 1.111 * 83.33 = 92.57963 -> 92.58
    expect(s.totals).toMatchObject({ materials: 0, cmt: 92.58, perGarment: 92.58 });
  });

  it("CMT 0 in a foreign currency with missing FX: still flagged, cmt 0", () => {
    const s = costSheet({ techPack: tp([], { currency: "EUR", cmtRate: 0 }), materials: [], priceLists: [], fxRates: [], style, date });
    expect(s.totals.cmt).toBe(0);
    expect(s.flags).toEqual(["No FX for EUR (cut-make-trim)"]);
  });

  it("flags list every missing rate and FX, in BOM order then CMT", () => {
    const s = costSheet({
      techPack: tp([{ materialId: "a", qtyPerGarment: 1 }, { materialId: "b", qtyPerGarment: 1 }, { materialId: "c", qtyPerGarment: 1 }], { currency: "JPY" }),
      materials: [mat("a"), mat("b"), mat("c")],
      priceLists: [pl("1", "b", "s", 1, "2026-01-01", { currency: "GBP" }), pl("2", "c", "s", 5, "2026-01-01")],
      fxRates: [],
      style,
      date,
    });
    expect(s.flags).toEqual(["No rate for M-a", "No FX for GBP (M-b)", "No FX for JPY (cut-make-trim)"]);
    expect(s.totals).toMatchObject({ materials: 5, cmt: 0, perGarment: 5 });
  });
});

describe("costSheet totals (AC3, AC4)", () => {
  it("paise residue: materials total equals the sum of rounded line amounts", () => {
    const ids = Array.from({ length: 30 }, (_, i) => `m${i}`);
    const s = costSheet({
      techPack: tp(ids.map((id) => ({ materialId: id, qtyPerGarment: 0.1 }))),
      materials: ids.map((id) => mat(id)),
      priceLists: ids.map((id, i) => pl(`p${i}`, id, "s", 33.33, "2026-01-01")),
      fxRates: [],
      style,
      date,
    });
    // each line 0.1 * 33.33 = 3.333 -> 3.33; 30 lines -> 99.90 (not 99.99)
    expect(s.lines.every((l) => l.amount === 3.33)).toBe(true);
    expect(s.totals.materials).toBe(99.9);
    const sum = s.lines.reduce((t, l) => t + (l.amount ?? 0), 0);
    expect(s.totals.materials).toBe(Math.round(sum * 100) / 100);
    expect(s.totals.perGarment).toBe(199.9);
  });

  it("half-paise line amount rounds up", () => {
    const s = one([mat("a")], [pl("1", "a", "s", 0.05, "2026-01-01")], [], 0.1);
    // 0.005 -> 0.01
    expect(s.lines[0].amount).toBe(0.01);
  });

  it("targetCost 0 gives gap equal to perGarment, not null", () => {
    const s = costSheet({ techPack: tp([], { targetCost: 0 }), materials: [], priceLists: [], fxRates: [], style, date });
    expect(s.totals.gapToTarget).toBe(100);
  });

  it("negative gaps when under target and under style cost", () => {
    const s = costSheet({ techPack: tp([], { targetCost: 150.555 }), materials: [], priceLists: [], fxRates: [], style, date });
    expect(s.totals.gapToTarget).toBe(-50.56);
    expect(s.totals.gapToStyleCost).toBe(-300);
  });

  it("zero gap when exactly at target", () => {
    const s = costSheet({ techPack: tp([], { targetCost: 100 }), materials: [], priceLists: [], fxRates: [], style, date });
    expect(s.totals.gapToTarget).toBe(0);
  });

  it("pctOfMrp: one decimal; null for mrp 0 and negative", () => {
    const at = (mrp: number) => costSheet({ techPack: tp([]), materials: [], priceLists: [], fxRates: [], style: { cost: 400, mrp }, date }).totals.pctOfMrp;
    expect(at(700)).toBe(14.3); // 14.2857
    expect(at(300)).toBe(33.3);
    expect(at(100)).toBe(100);
    expect(at(0)).toBeNull();
    expect(at(-5)).toBeNull();
    expect(at(0.01)).toBe(1000000);
  });

  it("empty BOM with no FX for CMT: everything zero, one flag", () => {
    const s = costSheet({ techPack: tp([], { currency: "USD", targetCost: 50 }), materials: [], priceLists: [], fxRates: [], style, date });
    expect(s.lines).toEqual([]);
    expect(s.totals).toMatchObject({ materials: 0, cmt: 0, perGarment: 0, gapToTarget: -50, gapToStyleCost: -400, pctOfMrp: 0 });
    expect(s.flags).toEqual(["No FX for USD (cut-make-trim)"]);
  });
});

describe("costSheet immutability", () => {
  it("does not mutate or reorder frozen inputs", () => {
    const priceLists = Object.freeze([pl("1", "a", "s1", 10, "2025-01-01"), pl("3", "a", "s2", 12, "2026-01-01"), pl("2", "a", "s3", 11, "2026-01-01")].map((p) => Object.freeze(p)));
    const fxRates = Object.freeze([fxr("f1", "USD", "INR", 80, "2025-01-01"), fxr("f2", "USD", "INR", 83, "2026-01-01")].map((f) => Object.freeze(f)));
    const materials = Object.freeze([Object.freeze(mat("a", { preferredSupplierId: "none" }))]);
    const techPack = Object.freeze(tp([{ materialId: "a", qtyPerGarment: 2 }], { currency: "USD", cmtRate: 1 }));
    const snapshot = JSON.stringify({ priceLists, fxRates, materials, techPack });
    const s = costSheet({ techPack, materials, priceLists, fxRates, style, date });
    expect(s.lines[0]).toMatchObject({ rate: 12, amount: 24 });
    expect(JSON.stringify({ priceLists, fxRates, materials, techPack })).toBe(snapshot);
    expect(priceLists.map((p) => p.id)).toEqual(["1", "3", "2"]);
  });
});
