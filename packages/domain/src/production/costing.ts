import type { FxRate, Material } from "../masters";
import { agreedRate, type PriceListEntry } from "../procurement/price-list";
import { latestRateToInr, round2 } from "../procurement/purchase-order";
import type { Style } from "../product/style";
import { bomFor, type TechPack } from "./tech-pack";

export type CostLine = {
  materialId: string;
  name: string;
  qty: number;
  uom: string;
  /** Rupees per unit; null when no rate could be worked out. */
  rate: number | null;
  rateSource: "agreed" | "latest" | "none";
  currency: string;
  /** Rupees; null when the line is left out of the total. */
  amount: number | null;
};

export type CostSheet = {
  lines: CostLine[];
  totals: {
    materials: number;
    cmt: number;
    perGarment: number;
    gapToTarget: number | null;
    gapToStyleCost: number | null;
    pctOfMrp: number | null;
  };
  flags: string[];
};

type Input = {
  techPack: Pick<TechPack, "bom" | "cmtRate" | "currency" | "targetCost">;
  materials: readonly Material[];
  priceLists: readonly PriceListEntry[];
  fxRates: readonly FxRate[];
  style: Pick<Style, "cost" | "mrp">;
  date: string;
  /** Cost this colour's BOM; without it only lines for every colour are costed. */
  colourCode?: string;
};

/** A style's cost per garment from its tech pack, worked out on the spot and never stored. */
export function costSheet({ techPack, materials, priceLists, fxRates, style, date, colourCode }: Input): CostSheet {
  const flags: string[] = [];
  const bom = colourCode ? bomFor(techPack, colourCode) : techPack.bom.filter((b) => b.colourCode === undefined);
  if (!colourCode && bom.length < techPack.bom.length) flags.push("Some lines are colour-specific; pick a colour");
  const lines = bom.map((b): CostLine => {
    const m = materials.find((x) => x.id === b.materialId);
    const name = m?.name ?? b.materialId;
    const base = { materialId: b.materialId, name, qty: b.qtyPerGarment, uom: b.uom };
    const entry =
      (m?.preferredSupplierId ? agreedRate(priceLists, m.preferredSupplierId, b.materialId, date) : null) ?? null;
    const source: CostLine["rateSource"] = entry ? "agreed" : "latest";
    const chosen =
      entry ??
      priceLists
        .filter((p) => p.materialId === b.materialId && p.validFrom <= date)
        .sort((a, c) => c.validFrom.localeCompare(a.validFrom) || c.id.localeCompare(a.id))[0];
    if (!chosen) {
      flags.push(`No rate for ${name}`);
      return { ...base, rate: null, rateSource: "none", currency: "INR", amount: null };
    }
    const fx = latestRateToInr(fxRates, chosen.currency);
    if (fx === undefined) {
      flags.push(`No FX for ${chosen.currency} (${name})`);
      return { ...base, rate: null, rateSource: source, currency: chosen.currency, amount: null };
    }
    const rate = round2(chosen.rate * fx);
    return { ...base, rate, rateSource: source, currency: chosen.currency, amount: round2(rate * b.qtyPerGarment) };
  });

  const materialsTotal = round2(lines.reduce((s, l) => s + (l.amount ?? 0), 0));
  const cmtFx = latestRateToInr(fxRates, techPack.currency);
  if (cmtFx === undefined) flags.push(`No FX for ${techPack.currency} (cut-make-trim)`);
  const cmt = cmtFx === undefined ? 0 : round2(techPack.cmtRate * cmtFx);
  const perGarment = round2(materialsTotal + cmt);
  return {
    lines,
    totals: {
      materials: materialsTotal,
      cmt,
      perGarment,
      gapToTarget: techPack.targetCost === undefined ? null : round2(perGarment - techPack.targetCost),
      gapToStyleCost: style.cost > 0 ? round2(perGarment - style.cost) : null,
      pctOfMrp: style.mrp > 0 ? Math.round((perGarment / style.mrp) * 1000) / 10 : null,
    },
    flags,
  };
}
