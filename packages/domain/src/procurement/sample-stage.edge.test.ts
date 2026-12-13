import { describe, expect, it } from "vitest";

import type { Actor } from "./requisition";
import { SAMPLE_STAGES, SAMPLE_STAGE_LABELS, SampleSchema, bulkSampleApproved, newSampleRound, type Sample } from "./sample";

const AT = "2026-12-10T10:00:00.000Z";
const sourcing: Actor = { id: "u-sourcing", name: "Name sourcing", role: "sourcing" };
const ctx = { user: sourcing, at: AT };
const TEE = "mat-gar-pace-tee";
const JOGGER = "mat-gar-drift-jogger";

const sample = (over: Partial<Sample> = {}): Sample => ({
  id: "s1",
  createdAt: "t",
  updatedAt: "t",
  number: "SMP-000001",
  materialId: TEE,
  supplierId: "sup-kavya",
  round: 1,
  requestedAt: AT,
  status: "approved",
  approvals: {},
  history: [],
  ...over,
});

const pp = (over: Partial<Sample> = {}) => sample({ stage: "pp", techPackVersion: 1, ...over });

describe("bulkSampleApproved: only an approved PP sample of that material at that version opens bulk (AC3)", () => {
  it("an approved PP sample of the material at the version is enough", () => {
    expect(bulkSampleApproved([pp()], TEE, 1)).toBe(true);
  });

  it.each(["requested", "received", "designer-approved", "rejected"] as const)("a PP sample that is %s does not open bulk", (status) => {
    expect(bulkSampleApproved([pp({ status })], TEE, 1)).toBe(false);
  });

  it("a PP sample approved at another tech-pack version does not count", () => {
    expect(bulkSampleApproved([pp({ techPackVersion: 1 })], TEE, 2)).toBe(false);
    expect(bulkSampleApproved([pp({ techPackVersion: 2 })], TEE, 1)).toBe(false);
  });

  it("an approved PP sample of another material does not count", () => {
    expect(bulkSampleApproved([pp({ materialId: JOGGER })], TEE, 1)).toBe(false);
  });

  it.each(SAMPLE_STAGES.filter((s) => s !== "pp"))("an approved %s sample at the version does not open bulk", (stage) => {
    expect(bulkSampleApproved([pp({ stage })], TEE, 1)).toBe(false);
  });

  it("an approved sample with no stage or no version does not open bulk", () => {
    expect(bulkSampleApproved([sample({ techPackVersion: 1 })], TEE, 1)).toBe(false);
    expect(bulkSampleApproved([sample({ stage: "pp" })], TEE, 1)).toBe(false);
  });

  it.each([
    ["a string", "1" as unknown as number],
    ["0", 0],
    ["negative", -1],
    ["NaN", Number.NaN],
    ["1.5", 1.5],
  ])("version as %s finds nothing", (_, version) => {
    expect(bulkSampleApproved([pp()], TEE, version)).toBe(false);
  });

  it("an empty list finds nothing", () => {
    expect(bulkSampleApproved([], TEE, 1)).toBe(false);
  });

  it("an empty material id finds nothing", () => {
    expect(bulkSampleApproved([pp()], "", 1)).toBe(false);
  });

  it("round 1 rejected then round 2 approved: bulk opens", () => {
    const r1 = pp({ id: "r1", status: "rejected" });
    const r2 = pp({ id: "r2", round: 2, previousSampleId: "r1", status: "approved" });
    expect(bulkSampleApproved([r1, r2], TEE, 1)).toBe(true);
    expect(bulkSampleApproved([r2, r1], TEE, 1)).toBe(true);
  });

  it("round 1 rejected and round 2 still waiting: bulk stays closed", () => {
    const r1 = pp({ id: "r1", status: "rejected" });
    const r2 = pp({ id: "r2", round: 2, previousSampleId: "r1", status: "received" });
    expect(bulkSampleApproved([r1, r2], TEE, 1)).toBe(false);
  });

  it("one material approved does not open another material in the same list", () => {
    const list = [pp(), pp({ id: "j", materialId: JOGGER, status: "received" })];
    expect(bulkSampleApproved(list, TEE, 1)).toBe(true);
    expect(bulkSampleApproved(list, JOGGER, 1)).toBe(false);
  });
});

describe("SampleSchema: stage and tech-pack version (AC1)", () => {
  const raw = (over: Record<string, unknown> = {}) => ({ ...sample(), ...over });

  it.each(SAMPLE_STAGES)("accepts stage %s", (stage) => {
    expect(SampleSchema.safeParse(raw({ stage })).success).toBe(true);
  });

  it.each(["", "PP", "bulk", "size set", 1, null])("rejects stage %j", (stage) => {
    expect(SampleSchema.safeParse(raw({ stage })).success).toBe(false);
  });

  it.each([0, 1.5, -1, Number.NaN, "1", null])("rejects tech-pack version %j", (techPackVersion) => {
    expect(SampleSchema.safeParse(raw({ techPackVersion })).success).toBe(false);
  });

  it.each([1, 2, 99])("accepts tech-pack version %d", (techPackVersion) => {
    expect(SampleSchema.safeParse(raw({ techPackVersion })).success).toBe(true);
  });

  it("a stored record from before stages loads with neither field", () => {
    const legacy = {
      id: "smp-001",
      createdAt: "t",
      updatedAt: "t",
      number: "SMP-000001",
      materialId: "mat-jer-ember",
      supplierId: "sup-shree",
      round: 1,
      requestedAt: AT,
      status: "requested",
      approvals: {},
      history: [],
    };
    const r = SampleSchema.safeParse(legacy);
    expect(r.success).toBe(true);
    if (!r.success) return;
    expect(r.data.stage).toBeUndefined();
    expect(r.data.techPackVersion).toBeUndefined();
    expect("stage" in r.data).toBe(false);
  });

  it("every stage has a label, incl. Size set and TOP", () => {
    expect(SAMPLE_STAGE_LABELS).toEqual({ proto: "Proto", fit: "Fit", "size-set": "Size set", pp: "PP", top: "TOP" });
  });
});

describe("newSampleRound keeps stage and tech-pack version (AC2)", () => {
  it("a staged sample's next round keeps both", () => {
    const r = newSampleRound(pp({ status: "rejected", stage: "fit", techPackVersion: 3 }), ctx, ["SMP-000001"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch).toMatchObject({ stage: "fit", techPackVersion: 3, round: 2, previousSampleId: "s1" });
    expect(SampleSchema.safeParse({ ...r.patch, id: "x", createdAt: "t", updatedAt: "t" }).success).toBe(true);
  });

  it("an unstaged sample's next round stays unstaged (no keys at all)", () => {
    const r = newSampleRound(sample({ status: "rejected" }), ctx, ["SMP-000001"]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect("stage" in r.patch).toBe(false);
    expect("techPackVersion" in r.patch).toBe(false);
  });

  it("only one of the two set: only that one is carried", () => {
    const a = newSampleRound(sample({ status: "rejected", stage: "proto" }), ctx, []);
    const b = newSampleRound(sample({ status: "rejected", techPackVersion: 2 }), ctx, []);
    expect(a.ok && b.ok).toBe(true);
    if (!a.ok || !b.ok) return;
    expect(a.patch.stage).toBe("proto");
    expect("techPackVersion" in a.patch).toBe(false);
    expect(b.patch.techPackVersion).toBe(2);
    expect("stage" in b.patch).toBe(false);
  });

  it("a refused new round carries nothing (not rejected yet)", () => {
    expect(newSampleRound(pp({ status: "received" }), ctx, []).ok).toBe(false);
  });
});
