import { describe, expect, it } from "vitest";

import { USER_ROLES, type UserRole } from "../masters";
import type { Actor, Ctx } from "../procurement/requisition";
import {
  approve,
  checkVersionFree,
  createTechPack,
  gradePom,
  measurementOk,
  newVersion,
  nextVersion,
  returnToDraft,
  submit,
  TECH_PACK_STATUSES,
  TechPackSchema,
  updateDraft,
  validateContent,
  type TechPack,
  type TechPackContent,
} from "./tech-pack";

const AT = "2026-12-10T10:00:00.000Z";
const user = (role: UserRole): Actor => ({ id: `u-${role}`, name: `N-${role}`, role });
const ctx = (role: UserRole): Ctx => ({ user: user(role), at: AT });
/** Actor has no status field; `can` reads one when present. */
const inactive = (role: UserRole): Ctx => ({ user: { ...user(role), status: "inactive" } as Actor, at: AT });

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

const content = (over: Partial<TechPackContent> = {}): TechPackContent => {
  const p = pack();
  return {
    constructionNotes: p.constructionNotes,
    changeNote: p.changeNote,
    poms: p.poms,
    bom: p.bom,
    cmtRate: p.cmtRate,
    currency: p.currency,
    attachments: p.attachments,
    ...over,
  };
};

const EDITORS: UserRole[] = ["designer", "founder"];
const APPROVERS: UserRole[] = ["founder"];
const others = (allowed: UserRole[]) => USER_ROLES.filter((r) => !allowed.includes(r));

describe("schema (AC1)", () => {
  it("accepts a valid pack and every status", () => {
    for (const status of TECH_PACK_STATUSES) expect(TechPackSchema.safeParse(pack({ status })).success).toBe(true);
  });
  it("accepts optional targetCost present or absent, rejects negative", () => {
    expect(TechPackSchema.safeParse(pack({ targetCost: 0 })).success).toBe(true);
    expect(TechPackSchema.safeParse(pack({ targetCost: -1 })).success).toBe(false);
  });
  it.each([
    ["version 0", { version: 0 }],
    ["version negative", { version: -1 }],
    ["version fractional", { version: 1.5 }],
    ["unknown status", { status: "rejected" as never }],
    ["lowercase currency", { currency: "inr" }],
    ["2-letter currency", { currency: "IN" }],
    ["4-letter currency", { currency: "INRR" }],
    ["empty currency", { currency: "" }],
    ["negative cmtRate", { cmtRate: -0.01 }],
    ["negative tolerance", { poms: [{ code: "A", name: "C", tolerance: -0.1, values: {} }] }],
    ["zero BOM qty", { bom: [{ materialId: "m", qtyPerGarment: 0, uom: "m" }] }],
    ["negative BOM qty", { bom: [{ materialId: "m", qtyPerGarment: -1, uom: "m" }] }],
    ["empty styleId", { styleId: "" }],
    ["empty number", { number: "" }],
  ])("rejects %s", (_l, over) => {
    expect(TechPackSchema.safeParse(pack(over as Partial<TechPack>)).success).toBe(false);
  });
  it("accepts boundary values: version 1, tolerance 0, cmtRate 0, tiny positive qty", () => {
    const p = pack({
      version: 1,
      cmtRate: 0,
      poms: [{ code: "A", name: "C", tolerance: 0, values: {} }],
      bom: [{ materialId: "m", qtyPerGarment: 0.0001, uom: "m" }],
    });
    expect(TechPackSchema.safeParse(p).success).toBe(true);
  });
  it("empty poms/bom/attachments/history are valid", () => {
    expect(TechPackSchema.safeParse(pack({ poms: [], bom: [], history: [] })).success).toBe(true);
  });
});

describe("version numbering and duplicates (AC1, AC3)", () => {
  it("nextVersion is 1 for a style with none, ignores other styles", () => {
    expect(nextVersion([], "st1")).toBe(1);
    expect(nextVersion([{ styleId: "st2", version: 9 }], "st1")).toBe(1);
  });
  it("nextVersion follows the max, even after a superseded chain with gaps", () => {
    const all = [1, 2, 5].map((v) => ({ styleId: "st1", version: v }));
    expect(nextVersion(all, "st1")).toBe(6);
  });
  it("checkVersionFree refuses a taken version of the same style only", () => {
    const all = [{ styleId: "st1", version: 2 }];
    expect(checkVersionFree(all, "st1", 2)).toMatch(/already exists/);
    expect(checkVersionFree(all, "st2", 2)).toBeNull();
    expect(checkVersionFree(all, "st1", 3)).toBeNull();
  });
});

describe("createTechPack (AC3)", () => {
  it("creates v1 draft with TP- number and one history line", () => {
    const r = createTechPack([], "st1", content(), ctx("designer"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.version).toBe(1);
    expect(r.patch.status).toBe("draft");
    expect(r.patch.number).toMatch(/^TP-\d+$/);
    expect(r.patch.history).toHaveLength(1);
    expect(r.patch.history[0]).toMatchObject({ at: AT });
  });
  it("numbers after existing TP numbers of any style", () => {
    const r = createTechPack([{ styleId: "st2", version: 1, number: "TP-000007" }], "st1", content(), ctx("founder"));
    expect(r.ok && r.patch.number).toBe("TP-000008");
  });
  it("refuses when the style already has a version", () => {
    const r = createTechPack([{ styleId: "st1", version: 1, number: "TP-000001" }], "st1", content(), ctx("designer"));
    expect(r.ok).toBe(false);
  });
  it.each(others(EDITORS))("refuses role %s", (role) => {
    expect(createTechPack([], "st1", content(), ctx(role)).ok).toBe(false);
  });
  it.each(EDITORS)("refuses inactive %s", (role) => {
    expect(createTechPack([], "st1", content(), inactive(role)).ok).toBe(false);
  });
  it("refuses invalid content", () => {
    expect(createTechPack([], "st1", content({ cmtRate: -1 }), ctx("designer")).ok).toBe(false);
  });
  it("result parses with the schema once given id/timestamps", () => {
    const r = createTechPack([], "st1", content(), ctx("designer"));
    if (!r.ok) throw new Error(r.error);
    expect(TechPackSchema.safeParse({ ...r.patch, id: "x", createdAt: AT, updatedAt: AT }).success).toBe(true);
  });
});

describe("validateContent (AC5)", () => {
  const pom = (code: string, tolerance = 1) => ({ code, name: "N", tolerance, values: {} });
  const bom = (materialId: string, qtyPerGarment = 1) => ({ materialId, qtyPerGarment, uom: "m" });
  it("accepts empty lists and zero tolerance / zero cmt", () => {
    expect(validateContent({ poms: [], bom: [], cmtRate: 0 })).toBeNull();
    expect(validateContent({ poms: [pom("A", 0)], bom: [], cmtRate: 0 })).toBeNull();
  });
  it.each([
    ["negative tolerance", { poms: [pom("A", -0.01)], bom: [], cmtRate: 0 }],
    ["NaN tolerance", { poms: [pom("A", NaN)], bom: [], cmtRate: 0 }],
    ["Infinity tolerance", { poms: [pom("A", Infinity)], bom: [], cmtRate: 0 }],
    ["duplicate POM code", { poms: [pom("A"), pom("A")], bom: [], cmtRate: 0 }],
    ["blank POM code", { poms: [pom("  ")], bom: [], cmtRate: 0 }],
    ["blank POM name", { poms: [{ ...pom("A"), name: " " }], bom: [], cmtRate: 0 }],
    ["zero qty", { poms: [], bom: [bom("m", 0)], cmtRate: 0 }],
    ["negative qty", { poms: [], bom: [bom("m", -1)], cmtRate: 0 }],
    ["NaN qty", { poms: [], bom: [bom("m", NaN)], cmtRate: 0 }],
    ["Infinity qty", { poms: [], bom: [bom("m", Infinity)], cmtRate: 0 }],
    ["duplicate material", { poms: [], bom: [bom("m"), bom("m")], cmtRate: 0 }],
    ["negative cmt", { poms: [], bom: [], cmtRate: -1 }],
    ["NaN cmt", { poms: [], bom: [], cmtRate: NaN }],
  ])("rejects %s", (_l, c) => {
    expect(validateContent(c)).toEqual(expect.any(String));
  });
  it("distinct codes and materials pass", () => {
    expect(validateContent({ poms: [pom("A"), pom("B")], bom: [bom("m1"), bom("m2")], cmtRate: 1 })).toBeNull();
  });
});

describe("updateDraft (AC5)", () => {
  it.each(["in-review", "approved", "superseded"] as const)("refuses editing a %s pack", (status) => {
    expect(updateDraft(pack({ status }), { constructionNotes: "x" }, ctx("founder")).ok).toBe(false);
  });
  it.each(others(EDITORS))("refuses role %s", (role) => {
    expect(updateDraft(pack(), { constructionNotes: "x" }, ctx(role)).ok).toBe(false);
  });
  it.each(EDITORS)("refuses inactive %s", (role) => {
    expect(updateDraft(pack(), { constructionNotes: "x" }, inactive(role)).ok).toBe(false);
  });
  it("edits a draft, keeps untouched fields, appends history", () => {
    const p = pack({ history: [{ at: "a", by: "b", text: "c" }] });
    const r = updateDraft(p, { constructionNotes: "x" }, ctx("designer"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.constructionNotes).toBe("x");
    expect(r.patch.bom).toEqual(p.bom);
    expect(r.patch.history).toHaveLength(2);
    expect(p.history).toHaveLength(1);
  });
  it("refuses a change that makes content invalid", () => {
    const dup = [
      { code: "A", name: "a", tolerance: 1, values: {} },
      { code: "A", name: "b", tolerance: 1, values: {} },
    ];
    expect(updateDraft(pack(), { poms: dup }, ctx("designer")).ok).toBe(false);
    expect(updateDraft(pack(), { bom: [{ materialId: "m", qtyPerGarment: 0, uom: "m" }] }, ctx("designer")).ok).toBe(false);
  });
});

describe("submit (AC2)", () => {
  it.each(EDITORS)("%s sends a draft to review with a history line", (role) => {
    const r = submit(pack(), ctx(role));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.status).toBe("in-review");
    expect(r.patch.history).toHaveLength(1);
  });
  it.each(others(EDITORS))("refuses role %s", (role) => {
    expect(submit(pack(), ctx(role)).ok).toBe(false);
  });
  it.each(EDITORS)("refuses inactive %s", (role) => {
    expect(submit(pack(), inactive(role)).ok).toBe(false);
  });
  it.each(["in-review", "approved", "superseded"] as const)("refuses from %s", (status) => {
    expect(submit(pack({ status }), ctx("founder")).ok).toBe(false);
  });
  it("refuses an invalid draft", () => {
    expect(submit(pack({ cmtRate: -1 }), ctx("designer")).ok).toBe(false);
  });
});

describe("approve (AC2)", () => {
  const review = pack({ id: "tp2", version: 2, status: "in-review" });
  it("founder approves; no prior approved means no superseded entry", () => {
    const r = approve(review, [review], ctx("founder"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.approved.status).toBe("approved");
    expect(r.patch.approved.history).toHaveLength(1);
    expect(r.patch.superseded).toBeUndefined();
  });
  it("supersedes the approved version of the same style only", () => {
    const prev = pack({ id: "tp1", version: 1, status: "approved", history: [{ at: "a", by: "b", text: "c" }] });
    const otherStyle = pack({ id: "tpX", styleId: "st2", status: "approved" });
    const otherStyle2 = pack({ id: "tpY", styleId: "st3", status: "approved" });
    const r = approve(review, [otherStyle, otherStyle2, prev, review], ctx("founder"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.superseded?.id).toBe("tp1");
    expect(r.patch.superseded?.patch.status).toBe("superseded");
    expect(r.patch.superseded?.patch.history).toHaveLength(2);
    expect(prev.history).toHaveLength(1);
  });
  it("does not supersede when only other styles have an approved version", () => {
    const r = approve(review, [pack({ id: "tpX", styleId: "st2", status: "approved" })], ctx("founder"));
    expect(r.ok && r.patch.superseded).toBeUndefined();
  });
  it("ignores superseded/draft versions of the same style", () => {
    const r = approve(review, [pack({ id: "tp0", status: "superseded" }), pack({ id: "tp9", status: "draft" })], ctx("founder"));
    expect(r.ok && r.patch.superseded).toBeUndefined();
  });
  it("adds the trimmed comment to the history line", () => {
    const r = approve(review, [], ctx("founder"), "  good  ");
    expect(r.ok && r.patch.approved.history?.[0]?.text).toMatch(/: good$/);
  });
  it.each(others(APPROVERS))("refuses role %s (designer cannot approve)", (role) => {
    expect(approve(review, [], ctx(role)).ok).toBe(false);
  });
  it("refuses an inactive founder", () => {
    expect(approve(review, [], inactive("founder")).ok).toBe(false);
  });
  it.each(["draft", "approved", "superseded"] as const)("refuses approving a %s pack", (status) => {
    expect(approve(pack({ status }), [], ctx("founder")).ok).toBe(false);
  });
});

describe("returnToDraft (AC2)", () => {
  const review = pack({ status: "in-review", history: [{ at: "a", by: "b", text: "c" }] });
  it("founder returns with a comment and a history line", () => {
    const r = returnToDraft(review, "  fix chest  ", ctx("founder"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.status).toBe("draft");
    expect(r.patch.history).toHaveLength(2);
    expect(r.patch.history![1]!.text).toMatch(/fix chest$/);
  });
  it.each(["", "   ", "\n\t"])("refuses blank comment %j", (c) => {
    expect(returnToDraft(review, c, ctx("founder")).ok).toBe(false);
  });
  it.each(others(APPROVERS))("refuses role %s", (role) => {
    expect(returnToDraft(review, "why", ctx(role)).ok).toBe(false);
  });
  it("refuses an inactive founder", () => {
    expect(returnToDraft(review, "why", inactive("founder")).ok).toBe(false);
  });
  it.each(["draft", "approved", "superseded"] as const)("refuses from %s", (status) => {
    expect(returnToDraft(pack({ status }), "why", ctx("founder")).ok).toBe(false);
  });
});

describe("newVersion (AC3)", () => {
  const v1 = pack({
    id: "tp1",
    number: "TP-000001",
    version: 1,
    status: "superseded",
  });
  const v2 = pack({
    id: "tp2",
    number: "TP-000002",
    version: 2,
    status: "approved",
    constructionNotes: "v2 notes",
    changeNote: "old note",
    targetCost: 400,
    poms: [{ code: "A", name: "Chest", tolerance: 1, values: { M: 50, L: 52 } }],
    bom: [{ materialId: "m1", qtyPerGarment: 2, uom: "m" }],
    attachments: [{ id: "a1", name: "f.png", sizeBytes: 1, type: "image/png", addedBy: "x", addedAt: "t" }],
    history: [{ at: "a", by: "b", text: "c" }],
  });
  it("copies the latest approved as v+1 draft after a superseded chain", () => {
    const r = newVersion([v1, v2], "st1", ctx("designer"));
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.version).toBe(3);
    expect(r.patch.status).toBe("draft");
    expect(r.patch.number).toBe("TP-000003");
    expect(r.patch.constructionNotes).toBe("v2 notes");
    expect(r.patch.targetCost).toBe(400);
    expect(r.patch.poms).toEqual(v2.poms);
    expect(r.patch.bom).toEqual(v2.bom);
    expect(r.patch.attachments).toEqual(v2.attachments);
    expect(r.patch.history).toHaveLength(1);
  });
  it("copy is deep: mutating it leaves the original alone", () => {
    const r = newVersion([v1, v2], "st1", ctx("designer"));
    if (!r.ok) throw new Error(r.error);
    r.patch.poms[0]!.values.M = 999;
    r.patch.poms.push({ code: "B", name: "x", tolerance: 0, values: {} });
    r.patch.bom[0]!.qtyPerGarment = 9;
    r.patch.attachments[0]!.name = "changed";
    expect(v2.poms).toHaveLength(1);
    expect(v2.poms[0]!.values.M).toBe(50);
    expect(v2.bom[0]!.qtyPerGarment).toBe(2);
    expect(v2.attachments[0]!.name).toBe("f.png");
  });
  it("omits targetCost when the source has none", () => {
    const r = newVersion([pack({ status: "approved" })], "st1", ctx("designer"));
    expect(r.ok && "targetCost" in r.patch).toBe(false);
  });
  it.each(["draft", "in-review"] as const)("refused while a %s exists for the style", (status) => {
    const open = pack({ id: "tp3", version: 3, status });
    expect(newVersion([v1, v2, open], "st1", ctx("designer")).ok).toBe(false);
  });
  it("a draft on another style does not block", () => {
    const open = pack({ id: "tpZ", styleId: "st2", status: "draft" });
    expect(newVersion([v2, open], "st1", ctx("designer")).ok).toBe(true);
  });
  it("refused when no approved version exists (only superseded, or none)", () => {
    expect(newVersion([v1], "st1", ctx("designer")).ok).toBe(false);
    expect(newVersion([], "st1", ctx("designer")).ok).toBe(false);
    expect(newVersion([pack({ styleId: "st2", status: "approved" })], "st1", ctx("designer")).ok).toBe(false);
  });
  it.each(others(EDITORS))("refuses role %s", (role) => {
    expect(newVersion([v2], "st1", ctx(role)).ok).toBe(false);
  });
  it.each(EDITORS)("refuses inactive %s", (role) => {
    expect(newVersion([v2], "st1", inactive(role)).ok).toBe(false);
  });
  it("the new version number is free for the style", () => {
    const r = newVersion([v1, v2], "st1", ctx("founder"));
    if (!r.ok) throw new Error(r.error);
    expect(checkVersionFree([v1, v2], "st1", r.patch.version)).toBeNull();
  });
});

describe("gradePom (AC4)", () => {
  it("base in the middle grades both ways", () => {
    expect(gradePom("M", 50, 2, ["XS", "S", "M", "L", "XL", "XXL"])).toEqual({ XS: 46, S: 48, M: 50, L: 52, XL: 54, XXL: 56 });
  });
  it("base at the start and at the end", () => {
    expect(gradePom("XS", 40, 1.5, ["XS", "XXL"])).toEqual({ XS: 40, XXL: 47.5 });
    expect(gradePom("XXL", 60, 2, ["XS", "XXL"])).toEqual({ XS: 50, XXL: 60 });
  });
  it("negative increment", () => {
    expect(gradePom("M", 50, -1, ["S", "L"])).toEqual({ S: 51, L: 49 });
  });
  it("zero increment gives the base everywhere", () => {
    expect(gradePom("M", 50, 0, ["XS", "XXL"])).toEqual({ XS: 50, XXL: 50 });
  });
  it("subset and unordered input still uses XS..XXL distance", () => {
    expect(gradePom("M", 50, 2, ["XL", "S"])).toEqual({ XL: 54, S: 48 });
  });
  it("rounds to 0.1 cm (float noise removed)", () => {
    const r = gradePom("M", 0.1, 0.2, ["L"]);
    expect(r.L).toBe(0.3);
    expect(gradePom("M", 50, 0.25, ["L"]).L).toBe(50.3);
    expect(gradePom("M", 50, 0.33, ["XXL"]).L).toBeUndefined();
    expect(gradePom("M", 50, 0.33, ["XXL"]).XXL).toBe(51);
  });
  it("base size not in the scale gives nothing", () => {
    expect(gradePom("XXXL", 50, 1, ["M"])).toEqual({});
    expect(gradePom("m", 50, 1, ["M"])).toEqual({});
  });
  it("unknown sizes in the list are skipped; empty list gives empty", () => {
    expect(gradePom("M", 50, 1, ["M", "3XL", ""])).toEqual({ M: 50 });
    expect(gradePom("M", 50, 1, [])).toEqual({});
  });
  it("base size need not be in the requested list", () => {
    expect(gradePom("M", 50, 1, ["L"])).toEqual({ L: 51 });
  });
  it("prototype-ish size names are not sizes", () => {
    const r = gradePom("M", 50, 1, ["__proto__", "toString"]);
    expect(Object.keys(r)).toEqual([]);
  });
});

describe("measurementOk (AC4)", () => {
  const pom = { tolerance: 0.3, values: { M: 50 } as Record<string, number> };
  it("inclusive at +tolerance and -tolerance with floats", () => {
    expect(measurementOk(pom, "M", 50.3)).toBe(true);
    expect(measurementOk(pom, "M", 49.7)).toBe(true);
  });
  it("just outside the tolerance fails on both sides", () => {
    expect(measurementOk(pom, "M", 50.31)).toBe(false);
    expect(measurementOk(pom, "M", 49.69)).toBe(false);
  });
  it("float spec 0.1+0.2 vs measured 0.3 with tolerance 0", () => {
    expect(measurementOk({ tolerance: 0, values: { M: 0.1 + 0.2 } }, "M", 0.3)).toBe(true);
  });
  it("tolerance 0 needs an exact match", () => {
    const z = { tolerance: 0, values: { M: 50 } };
    expect(measurementOk(z, "M", 50)).toBe(true);
    expect(measurementOk(z, "M", 50.1)).toBe(false);
    expect(measurementOk(z, "M", 49.9)).toBe(false);
  });
  it.each([NaN, Infinity, -Infinity])("non-finite measurement %s is false", (m) => {
    expect(measurementOk({ tolerance: Infinity, values: { M: 50 } }, "M", m)).toBe(false);
  });
  it("unknown size is false", () => {
    expect(measurementOk(pom, "L", 50)).toBe(false);
    expect(measurementOk(pom, "", 50)).toBe(false);
  });
  it.each(["toString", "__proto__", "constructor", "hasOwnProperty"])("prototype key %s is false", (k) => {
    expect(measurementOk(pom, k, 50)).toBe(false);
  });
  it("non-finite spec value is false", () => {
    expect(measurementOk({ tolerance: 1, values: { M: NaN } }, "M", 50)).toBe(false);
  });
});
