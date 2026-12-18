import { z } from "zod";

import type { Material } from "../masters";

export const MAX_BOM_LEVELS = 6;

export const BomLineSchema = z.object({
  materialId: z.string().min(1),
  qtyPerGarment: z.number().gt(0),
  uom: z.string().min(1),
  /** When set, the line applies to this colour only; otherwise to every colour. */
  colourCode: z.string().min(1).optional(),
  /** Extra material lost in making, in percent of the quantity; absent = 0. */
  shrinkagePct: z.number().min(0).lt(100).optional(),
});
export type BomLine = z.infer<typeof BomLineSchema>;

type BomMaterial = Pick<Material, "id" | "kind" | "name" | "bom">;

export type ExplodedLine = { materialId: string; uom: string; qty: number };

/** Null when the lines are valid, otherwise the first problem as one sentence. */
export function bomLinesProblem(bom: readonly BomLine[]): string | null {
  const seen = new Set<string>();
  const coloured = new Map<string, boolean>();
  for (const b of bom) {
    if (!(b.qtyPerGarment > 0) || !Number.isFinite(b.qtyPerGarment)) return "Each material needs a quantity above 0.";
    if (b.shrinkagePct !== undefined && !(b.shrinkagePct >= 0 && b.shrinkagePct < 100))
      return "Shrinkage must be 0 or more and below 100 %.";
    const isColoured = b.colourCode !== undefined;
    if (coloured.has(b.materialId) && coloured.get(b.materialId) !== isColoured)
      return "A material cannot be both for every colour and for one colour; make all its lines colour-specific or none.";
    coloured.set(b.materialId, isColoured);
    const key = `${b.materialId}\u0000${b.colourCode ?? ""}`;
    if (seen.has(key)) return "A material is listed twice in the materials list for the same colour.";
    seen.add(key);
  }
  return null;
}

function nameOf(byId: ReadonlyMap<string, BomMaterial>, id: string): string {
  return byId.get(id)?.name ?? id;
}

/** The first tree-rule problem for one line at `level`, given the semi-finished ids above it. */
function lineProblem(
  line: BomLine,
  level: number,
  path: readonly string[],
  byId: ReadonlyMap<string, BomMaterial>,
): string | null {
  const name = nameOf(byId, line.materialId);
  if (level > MAX_BOM_LEVELS) return `The materials list is more than ${MAX_BOM_LEVELS} levels deep at ${name}.`;
  const at = path.indexOf(line.materialId);
  if (at >= 0) {
    const names = [...path.slice(at), line.materialId].map((id) => nameOf(byId, id));
    return `${name} is made from itself (${names.join(" → ")}).`;
  }
  const m = byId.get(line.materialId);
  if (!m) return null;
  if (m.kind !== "semi-finished") return m.bom !== undefined ? "Only semi-finished items have their own materials list." : null;
  if (!m.bom || m.bom.length === 0) return `${name} has no materials list yet.`;
  return null;
}

/** Walks every line, whatever its colour; the first tree-rule problem, or null. */
export function bomTreeProblem(
  bom: readonly BomLine[],
  materials: readonly BomMaterial[],
  opts: { selfId?: string; startLevel: number },
): string | null {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const walk = (lines: readonly BomLine[], level: number, path: readonly string[]): string | null => {
    for (const l of lines) {
      const bad = lineProblem(l, level, path, byId);
      if (bad) return bad;
      const m = byId.get(l.materialId);
      if (m?.kind === "semi-finished" && m.bom) {
        const deeper = walk(m.bom, level + 1, [...path, l.materialId]);
        if (deeper) return deeper;
      }
    }
    return null;
  };
  return walk(bom, opts.startLevel, opts.selfId === undefined ? [] : [opts.selfId]);
}

/** The first problem with a material's own materials list (it is used at level 2 or below), or null. */
export function semiFinishedProblems(material: BomMaterial, materials: readonly BomMaterial[]): string | null {
  if (material.kind !== "semi-finished")
    return material.bom !== undefined ? "Only semi-finished items have their own materials list." : null;
  if (!material.bom || material.bom.length === 0) return `${material.name} has no materials list yet.`;
  return (
    bomTreeProblem(material.bom, materials, { selfId: material.id, startLevel: 2 }) ?? bomLinesProblem(material.bom)
  );
}

/**
 * Raw materials for `pieces` garments: semi-finished lines are replaced by their own lists, shrinkage
 * compounding down the levels. A branch with a problem is skipped and the first problem named.
 */
export function explodeBomRaw(
  bom: readonly BomLine[],
  colourCode: string | undefined,
  materials: readonly BomMaterial[],
  pieces = 1,
): { lines: ExplodedLine[]; problem: string | null } {
  const byId = new Map(materials.map((m) => [m.id, m]));
  const totals = new Map<string, ExplodedLine>();
  let problem: string | null = null;
  const walk = (lines: readonly BomLine[], factor: number, level: number, path: readonly string[]): void => {
    for (const l of lines) {
      if (l.colourCode !== undefined && l.colourCode !== colourCode) continue;
      const bad = lineProblem(l, level, path, byId);
      if (bad) {
        problem ??= bad;
        continue;
      }
      const qty = factor * l.qtyPerGarment * (1 + (l.shrinkagePct ?? 0) / 100);
      const m = byId.get(l.materialId);
      if (m?.kind === "semi-finished" && m.bom) {
        walk(m.bom, qty, level + 1, [...path, l.materialId]);
        continue;
      }
      const t = totals.get(l.materialId);
      if (t) t.qty += qty;
      else totals.set(l.materialId, { materialId: l.materialId, uom: l.uom, qty });
    }
  };
  walk(bom, pieces, 1, []);
  const lines = [...totals.values()].map((t) => ({ ...t, qty: t.qty === 0 ? 0 : t.qty }));
  return { lines, problem };
}

/** `explodeBomRaw` with each quantity rounded to 3 decimals, once, at the end. */
export function explodeBom(
  bom: readonly BomLine[],
  colourCode: string | undefined,
  materials: readonly BomMaterial[],
  pieces = 1,
): { lines: ExplodedLine[]; problem: string | null } {
  const r = explodeBomRaw(bom, colourCode, materials, pieces);
  return {
    ...r,
    lines: r.lines.map((t) => {
      const q = Math.round(t.qty * 1000) / 1000;
      return { ...t, qty: q === 0 ? 0 : q };
    }),
  };
}
