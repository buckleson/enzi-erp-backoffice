import { describe, expect, it } from "vitest";

import type { Actor } from "../procurement/requisition";
import {
  approve,
  bomFor,
  checkVersionFree,
  createTechPack,
  gradePom,
  measurementOk,
  newVersion,
  nextVersion,
  returnToDraft,
  submit,
  updateDraft,
  validateContent,
  type TechPack,
} from "./tech-pack";

const user = (role: Actor["role"]): Actor => ({ id: `u-${role}`, name: role, role });
const ctx = (role: Actor["role"]) => ({ user: user(role), at: "2026-12-10T10:00:00.000Z" });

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
  poms: [{ code: "A", name: "Chest", tolerance: 1, values: { M: 50 } }],
  bom: [{ materialId: "m1", qtyPerGarment: 1.5, uom: "m" }],
  cmtRate: 100,
  currency: "INR",
  attachments: [],
  history: [],
  ...over,
});

const content = (p: TechPack) => ({
  constructionNotes: p.constructionNotes,
  changeNote: p.changeNote,
  poms: p.poms,
  bom: p.bom,
  cmtRate: p.cmtRate,
  currency: p.currency,
  attachments: p.attachments,
});

describe("flow", () => {
  it("submit, approve supersedes the previous approved, return needs a comment", () => {
    expect(submit(pack(), ctx("designer")).ok).toBe(true);
    expect(submit(pack(), ctx("sourcing")).ok).toBe(false);
    expect(submit(pack({ status: "approved" }), ctx("designer")).ok).toBe(false);
    const review = pack({ id: "tp2", version: 2, status: "in-review" });
    const old = pack({ status: "approved" });
    expect(approve(review, [old, review], ctx("designer")).ok).toBe(false);
    const r = approve(review, [old, review], ctx("founder"));
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.approved.status).toBe("approved");
    expect(r.patch.superseded).toMatchObject({ id: "tp1", patch: { status: "superseded" } });
    expect(r.patch.approved.history).toHaveLength(1);
    expect(returnToDraft(review, "  ", ctx("founder")).ok).toBe(false);
    expect(returnToDraft(review, "fix", ctx("designer")).ok).toBe(false);
    const d = returnToDraft(review, "fix", ctx("founder"));
    expect(d.ok && d.patch.status).toBe("draft");
  });
});

describe("versions", () => {
  it("creates v1 once, then copies the latest approved", () => {
    const first = createTechPack([], "st1", content(pack()), ctx("designer"));
    expect(first.ok && first.patch.version).toBe(1);
    expect(createTechPack([pack()], "st1", content(pack()), ctx("designer")).ok).toBe(false);
    expect(nextVersion([pack()], "st1")).toBe(2);
    expect(nextVersion([pack()], "other")).toBe(1);
    expect(checkVersionFree([pack()], "st1", 1)).not.toBeNull();
    expect(checkVersionFree([pack()], "st1", 2)).toBeNull();
    const a = pack({ status: "approved", history: [{ at: "x", by: "y", text: "z" }] });
    const n = newVersion([a], "st1", ctx("designer"));
    if (!n.ok) throw new Error(n.error);
    expect(n.patch).toMatchObject({ version: 2, status: "draft", number: "TP-000002" });
    expect(n.patch.history).toHaveLength(1);
    expect(n.patch.history[0].text).toContain("from version 1");
    expect(newVersion([a, pack({ id: "x", version: 2, status: "in-review" })], "st1", ctx("designer")).ok).toBe(false);
    expect(newVersion([pack()], "st1", ctx("designer")).ok).toBe(false);
  });
});

describe("grading and measuring", () => {
  it("grades by distance from the base size, only the given sizes", () => {
    expect(gradePom("M", 50, 2, ["S", "M", "XL"])).toEqual({ S: 48, M: 50, XL: 54 });
    expect(gradePom("M", 50, 0.25, ["XS", "XXL"])).toEqual({ XS: 49.5, XXL: 50.8 });
    expect(gradePom("Q", 50, 2, ["M"])).toEqual({});
  });
  it("measurementOk is inclusive and float-safe", () => {
    const p = { tolerance: 0.3, values: { M: 50 } };
    expect(measurementOk(p, "M", 50.3)).toBe(true);
    expect(measurementOk({ tolerance: 0.1, values: { M: 0.2 } }, "M", 0.3)).toBe(true);
    expect(measurementOk(p, "M", 50.4)).toBe(false);
    expect(measurementOk(p, "L", 50)).toBe(false);
    expect(measurementOk(p, "M", Number.NaN)).toBe(false);
    expect(measurementOk(p, "toString", 50)).toBe(false);
  });
});

describe("updateDraft", () => {
  it("an explicit undefined targetCost clears it, an absent key keeps it", () => {
    const p = { ...pack(), targetCost: 500 };
    const cleared = updateDraft(p, { targetCost: undefined }, ctx("designer"));
    expect(cleared.ok && cleared.patch.targetCost).toBeUndefined();
    const kept = updateDraft(p, { cmtRate: 1 }, ctx("designer"));
    expect(kept.ok && kept.patch.targetCost).toBe(500);
  });

  it("edits drafts only and validates", () => {
    expect(updateDraft(pack(), { cmtRate: 120 }, ctx("designer")).ok).toBe(true);
    for (const status of ["in-review", "approved", "superseded"] as const) {
      expect(updateDraft(pack({ status }), { cmtRate: 1 }, ctx("designer")).ok).toBe(false);
    }
    const bom = (qtyPerGarment: number) => [{ materialId: "m1", qtyPerGarment, uom: "m" }];
    expect(updateDraft(pack(), { bom: bom(0) }, ctx("designer")).ok).toBe(false);
    expect(updateDraft(pack(), { bom: [...bom(1), ...bom(2)] }, ctx("designer")).ok).toBe(false);
    const pom = { code: "A", name: "Chest", tolerance: 1, values: {} };
    expect(updateDraft(pack(), { poms: [{ ...pom, tolerance: -1 }] }, ctx("designer")).ok).toBe(false);
    expect(updateDraft(pack(), { poms: [pom, pom] }, ctx("designer")).ok).toBe(false);
    expect(updateDraft(pack(), { cmtRate: 1 }, ctx("sourcing")).ok).toBe(false);
  });
});

describe("colour-specific BOM", () => {
  const line = (materialId: string, colourCode?: string) => ({ materialId, qtyPerGarment: 1, uom: "m", ...(colourCode ? { colourCode } : {}) });
  const check = (bom: ReturnType<typeof line>[]) => validateContent({ poms: [], bom, cmtRate: 0 });

  it("allows one line per material and colour, refuses mixing and duplicates", () => {
    expect(check([line("m", "red"), line("m", "blue"), line("n")])).toBeNull();
    expect(check([line("m"), line("m", "red")])).toMatch(/both/);
    expect(check([line("m", "red"), line("m")])).toMatch(/both/);
    expect(check([line("m", "red"), line("m", "red")])).toMatch(/twice/);
    expect(check([line("m"), line("m")])).toMatch(/twice/);
  });

  it("bomFor returns uncoloured lines plus that colour's lines", () => {
    const bom = [line("a"), line("b", "red"), line("b", "blue")];
    expect(bomFor({ bom }, "red")).toEqual([line("a"), line("b", "red")]);
    expect(bomFor({ bom }, "green")).toEqual([line("a")]);
  });
});
