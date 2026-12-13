import { z } from "zod";

import { can } from "../access";
import { nextNumber } from "../masters";
import { AttachmentSchema } from "../procurement/attachment";
import {
  HistoryEntrySchema,
  historyEntry,
  recordFields,
  type Ctx,
  type Result,
} from "../procurement/requisition";
import { STYLE_SIZES } from "../product/style";

export const TECH_PACK_STATUSES = ["draft", "in-review", "approved", "superseded"] as const;
export type TechPackStatus = (typeof TECH_PACK_STATUSES)[number];

export const PomSchema = z.object({
  code: z.string().min(1),
  name: z.string().min(1),
  /** Allowed deviation in cm, either way. */
  tolerance: z.number().min(0),
  /** Size → measurement in cm. */
  values: z.record(z.string(), z.number()),
});
export type Pom = z.infer<typeof PomSchema>;

export const BomLineSchema = z.object({
  materialId: z.string().min(1),
  qtyPerGarment: z.number().gt(0),
  uom: z.string().min(1),
  /** When set, the line applies to this colour only; otherwise to every colour. */
  colourCode: z.string().min(1).optional(),
});
export type BomLine = z.infer<typeof BomLineSchema>;

export const TechPackSchema = z.object({
  ...recordFields,
  number: z.string().min(1),
  styleId: z.string().min(1),
  version: z.number().int().min(1),
  status: z.enum(TECH_PACK_STATUSES),
  constructionNotes: z.string(),
  changeNote: z.string(),
  poms: z.array(PomSchema),
  bom: z.array(BomLineSchema),
  cmtRate: z.number().min(0),
  currency: z.string().regex(/^[A-Z]{3}$/),
  targetCost: z.number().min(0).optional(),
  attachments: z.array(AttachmentSchema),
  history: z.array(HistoryEntrySchema),
});
export type TechPack = z.infer<typeof TechPackSchema>;

/** The fields a designer edits while the pack is a draft. */
export type TechPackContent = Pick<
  TechPack,
  "constructionNotes" | "changeNote" | "poms" | "bom" | "cmtRate" | "currency" | "targetCost" | "attachments"
>;

export type TechPackPatch = Partial<Pick<TechPack, "status" | "history">>;
export type NewTechPack = Omit<TechPack, "id" | "createdAt" | "updatedAt">;

const NO_EDIT = "Only the designer or the founder can edit a tech pack.";

/** The next free version number for a style (1 when it has none). */
export function nextVersion(all: readonly Pick<TechPack, "styleId" | "version">[], styleId: string): number {
  return Math.max(0, ...all.filter((t) => t.styleId === styleId).map((t) => t.version)) + 1;
}

/** Null when `version` is free for the style, otherwise one sentence saying why not. */
export function checkVersionFree(
  all: readonly Pick<TechPack, "styleId" | "version">[],
  styleId: string,
  version: number,
): string | null {
  return all.some((t) => t.styleId === styleId && t.version === version)
    ? `Version ${version} of this style already exists.`
    : null;
}

/** The BOM lines that apply to a colour: uncoloured lines plus that colour's own. */
export function bomFor(techPack: Pick<TechPack, "bom">, colourCode: string): BomLine[] {
  return techPack.bom.filter((b) => b.colourCode === undefined || b.colourCode === colourCode);
}

/** Null when the content is valid, otherwise the first problem as one sentence. */
export function validateContent(c: Pick<TechPackContent, "poms" | "bom" | "cmtRate">): string | null {
  const codes = new Set<string>();
  for (const p of c.poms) {
    if (!p.code.trim() || !p.name.trim()) return "Every measurement needs a code and a name.";
    if (!(p.tolerance >= 0) || !Number.isFinite(p.tolerance)) return `Tolerance for ${p.code} must be 0 or more.`;
    if (codes.has(p.code)) return `Measurement code ${p.code} is used twice.`;
    codes.add(p.code);
  }
  const seen = new Set<string>();
  const coloured = new Map<string, boolean>();
  for (const b of c.bom) {
    if (!(b.qtyPerGarment > 0) || !Number.isFinite(b.qtyPerGarment)) return "Each material needs a quantity above 0.";
    const isColoured = b.colourCode !== undefined;
    if (coloured.has(b.materialId) && coloured.get(b.materialId) !== isColoured)
      return "A material cannot be both for every colour and for one colour; make all its lines colour-specific or none.";
    coloured.set(b.materialId, isColoured);
    const key = `${b.materialId}\u0000${b.colourCode ?? ""}`;
    if (seen.has(key)) return "A material is listed twice in the materials list for the same colour.";
    seen.add(key);
  }
  if (!(c.cmtRate >= 0) || !Number.isFinite(c.cmtRate)) return "The cut-make-trim rate must be 0 or more.";
  return null;
}

/** Version 1 of a style, as a draft. Refused when the style already has a version. */
export function createTechPack(
  all: readonly Pick<TechPack, "styleId" | "version" | "number">[],
  styleId: string,
  content: TechPackContent,
  ctx: Ctx,
): Result<NewTechPack> {
  if (!can(ctx.user, "techpack.edit")) return { ok: false, error: NO_EDIT };
  const taken = checkVersionFree(all, styleId, 1);
  if (taken) return { ok: false, error: "This style already has a tech pack; start a new version of it." };
  const bad = validateContent(content);
  if (bad) return { ok: false, error: bad };
  return {
    ok: true,
    patch: {
      ...content,
      number: nextNumber("TP", all.map((t) => t.number)),
      styleId,
      version: 1,
      status: "draft",
      history: [historyEntry(ctx, `${ctx.user.name} created version 1.`)],
    },
  };
}

/** Edit a draft. In-review, approved and superseded versions are locked. */
export function updateDraft(
  pack: TechPack,
  changes: Partial<TechPackContent>,
  ctx: Ctx,
): Result<TechPackContent & { history: TechPack["history"] }> {
  if (!can(ctx.user, "techpack.edit")) return { ok: false, error: NO_EDIT };
  if (pack.status !== "draft") return { ok: false, error: "Only a draft can be edited; start a new version to change an approved pack." };
  const next: TechPackContent = {
    constructionNotes: pack.constructionNotes,
    changeNote: pack.changeNote,
    poms: pack.poms,
    bom: pack.bom,
    cmtRate: pack.cmtRate,
    currency: pack.currency,
    targetCost: pack.targetCost,
    attachments: pack.attachments,
    ...changes,
  };
  const bad = validateContent(next);
  if (bad) return { ok: false, error: bad };
  return { ok: true, patch: { ...next, history: [...pack.history, historyEntry(ctx, `${ctx.user.name} edited the draft.`)] } };
}

export function submit(pack: TechPack, ctx: Ctx): Result<TechPackPatch> {
  if (!can(ctx.user, "techpack.edit")) return { ok: false, error: NO_EDIT };
  if (pack.status !== "draft") return { ok: false, error: "Only a draft can be sent for review." };
  const bad = validateContent(pack);
  if (bad) return { ok: false, error: bad };
  return {
    ok: true,
    patch: { status: "in-review", history: [...pack.history, historyEntry(ctx, `${ctx.user.name} sent version ${pack.version} for approval.`)] },
  };
}

export type ApprovePatch = {
  approved: TechPackPatch;
  /** The previously approved version of the same style, now superseded; absent for a first approval. */
  superseded?: { id: string; patch: TechPackPatch };
};

export function approve(
  pack: TechPack,
  all: readonly Pick<TechPack, "id" | "styleId" | "status" | "history">[],
  ctx: Ctx,
  comment?: string,
): Result<ApprovePatch> {
  if (!can(ctx.user, "techpack.approve")) return { ok: false, error: "Only the founder can approve a tech pack." };
  if (pack.status !== "in-review") return { ok: false, error: "Only a pack in review can be approved." };
  const note = comment?.trim();
  const tail = note ? `: ${note}` : ".";
  const previous = all.find((t) => t.styleId === pack.styleId && t.status === "approved" && t.id !== pack.id);
  return {
    ok: true,
    patch: {
      approved: {
        status: "approved",
        history: [...pack.history, historyEntry(ctx, `${ctx.user.name} approved version ${pack.version}${tail}`)],
      },
      ...(previous
        ? {
            superseded: {
              id: previous.id,
              patch: {
                status: "superseded" as const,
                history: [...previous.history, historyEntry(ctx, `Superseded by version ${pack.version}.`)],
              },
            },
          }
        : {}),
    },
  };
}

export function returnToDraft(pack: TechPack, comment: string, ctx: Ctx): Result<TechPackPatch> {
  if (!can(ctx.user, "techpack.approve")) return { ok: false, error: "Only the founder can send a tech pack back." };
  if (pack.status !== "in-review") return { ok: false, error: "Only a pack in review can be sent back." };
  const why = comment.trim();
  if (!why) return { ok: false, error: "Say what needs to change, so the designer knows." };
  return {
    ok: true,
    patch: { status: "draft", history: [...pack.history, historyEntry(ctx, `${ctx.user.name} sent version ${pack.version} back to draft: ${why}`)] },
  };
}

/** Copy of the latest approved version as the next draft. Refused while a draft or in-review version exists. */
export function newVersion(
  all: readonly TechPack[],
  styleId: string,
  ctx: Ctx,
): Result<NewTechPack> {
  if (!can(ctx.user, "techpack.edit")) return { ok: false, error: NO_EDIT };
  const mine = all.filter((t) => t.styleId === styleId);
  if (mine.some((t) => t.status === "draft" || t.status === "in-review")) {
    return { ok: false, error: "This style already has a version being worked on." };
  }
  const approved = mine.filter((t) => t.status === "approved").sort((a, b) => b.version - a.version)[0];
  if (!approved) return { ok: false, error: "There is no approved version to copy yet." };
  const version = nextVersion(all, styleId);
  return {
    ok: true,
    patch: {
      number: nextNumber("TP", all.map((t) => t.number)),
      styleId,
      version,
      status: "draft",
      constructionNotes: approved.constructionNotes,
      changeNote: "",
      poms: structuredClone(approved.poms),
      bom: structuredClone(approved.bom),
      cmtRate: approved.cmtRate,
      currency: approved.currency,
      ...(approved.targetCost !== undefined ? { targetCost: approved.targetCost } : {}),
      attachments: structuredClone(approved.attachments),
      history: [historyEntry(ctx, `${ctx.user.name} created version ${version} from version ${approved.version}.`)],
    },
  };
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Each requested size = base + increment x its steps from the base size in XS..XXL order, to 0.1 cm. */
export function gradePom(
  baseSize: string,
  baseValue: number,
  increment: number,
  sizes: readonly string[],
): Record<string, number> {
  const order: readonly string[] = STYLE_SIZES;
  const base = order.indexOf(baseSize);
  const out: Record<string, number> = {};
  if (base < 0) return out;
  for (const s of sizes) {
    const i = order.indexOf(s);
    if (i >= 0) out[s] = round1(baseValue + (i - base) * increment);
  }
  return out;
}

/** True when |measured - spec| is within the tolerance (inclusive). False for a size the POM lacks or a non-finite measurement. */
export function measurementOk(pom: Pick<Pom, "tolerance" | "values">, size: string, measured: number): boolean {
  if (!Number.isFinite(measured)) return false;
  const spec = Object.hasOwn(pom.values, size) ? pom.values[size] : undefined;
  if (spec === undefined || !Number.isFinite(spec)) return false;
  return Math.abs(measured - spec) <= pom.tolerance + 1e-9;
}
