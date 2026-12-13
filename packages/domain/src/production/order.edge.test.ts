import { describe, expect, it } from "vitest";

import { USER_ROLES } from "../masters";
import { PO_STATUSES, type PurchaseOrder } from "../procurement/purchase-order";
import type { Actor, Ctx } from "../procurement/requisition";
import {
  addStageReport,
  createProductionOrder,
  defaultPlan,
  lateStages,
  piecesFromRatio,
  planProblems,
  recordStageLateReason,
  wipByStage,
  type NewProductionOrderInput,
  type ProductionOrder,
  type StageReport,
} from "./order";

const user = (role: Actor["role"]): Actor => ({ id: `u-${role}`, name: role, role });
const ctx = (role: Actor["role"] = "sourcing"): Ctx => ({ user: user(role), at: "2026-12-13T10:00:00.000Z" });
const inactiveCtx = (): Ctx => ({ user: { ...user("sourcing"), status: "inactive" } as Actor, at: "2026-12-13T10:00:00.000Z" });
const TODAY = "2026-12-13";

const err = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

const po = (over: Partial<NewProductionOrderInput["po"]> = {}): NewProductionOrderInput["po"] => ({
  id: "po1",
  number: "PO-IN-000224",
  kind: "job-work",
  status: "sent",
  components: [{ materialId: "fab", qtyPerUnit: 1.2, uom: "m" }],
  lines: [{ id: "l1", materialId: "gar", qty: 100, uom: "pcs", rate: 10, taxPct: 5, tolerancePct: 0, dueDate: "2027-01-31", receivedQty: 0, invoicedQty: 0 }],
  ...over,
});

const input = (over: Partial<NewProductionOrderInput> = {}): NewProductionOrderInput => ({
  po: po(),
  poLineId: "l1",
  material: { kind: "garment", styleCode: "pace-tee", colourCode: "ember" },
  style: { id: "st1", code: "pace-tee", sizes: ["S", "M", "L"] },
  techPack: { id: "tp1", version: 3, status: "approved" },
  bulkSampleApproved: true,
  fabricBy: "enzi",
  sizeRatio: [
    { size: "S", qty: 30 },
    { size: "M", qty: 50 },
    { size: "L", qty: 20 },
  ],
  plan: defaultPlan("2027-01-31"),
  existing: [],
  ...over,
});

const rep = (stage: StageReport["stage"], inn: number, good: number, rejected = 0, done?: boolean): StageReport => ({
  stage,
  on: "2026-12-01",
  in: inn,
  good,
  rejected,
  ...(done ? { done: true } : {}),
  note: "",
  by: "sourcing",
  at: "t",
});

const order = (over: Partial<ProductionOrder> = {}): ProductionOrder => ({
  id: "prd1",
  createdAt: "t",
  updatedAt: "t",
  number: "PRD-000001",
  poId: "po1",
  poLineId: "l1",
  styleId: "st1",
  colourCode: "ember",
  techPackId: "tp1",
  techPackVersion: 3,
  fabricBy: "enzi",
  sizeRatio: [{ size: "M", qty: 100 }],
  // cut 2026-11-29, stitch 12-10, finish 12-13, pack 12-17, final 12-18, exFactory 12-20
  plan: defaultPlan("2026-12-20"),
  reports: [],
  lateReasons: {},
  status: "planned",
  history: [],
  ...over,
});

// ---------------- AC1 create ----------------

describe("createProductionOrder - AC1 refusals and result", () => {
  it("refuses a goods PO and a PO with no kind (missing = goods)", () => {
    expect(err(createProductionOrder(input({ po: po({ kind: "goods" }) }), ctx()))).toMatch(/not a job-work/);
    expect(err(createProductionOrder(input({ po: po({ kind: undefined }) }), ctx()))).toMatch(/not a job-work/);
  });

  const blocked: Record<string, RegExp> = {
    draft: /draft/,
    "pending-approval": /waiting for approval/,
    cancelled: /cancelled/,
    received: /received/,
    closed: /closed/,
  };
  it.each(PO_STATUSES.map((s) => [s] as const))("PO status %s: refused only for the blocked set, with a plain message", (status) => {
    const r = createProductionOrder(input({ po: po({ status: status as PurchaseOrder["status"] }) }), ctx());
    if (blocked[status]) {
      expect(r.ok).toBe(false);
      expect(err(r)).toMatch(blocked[status]);
      expect(err(r)).toContain("PO-IN-000224");
    } else {
      expect(err(r)).toBeNull();
    }
  });

  it.each([
    ["fabric kind", { kind: "fabric", styleCode: "pace-tee", colourCode: "ember" }],
    ["no style code", { kind: "garment", colourCode: "ember" }],
    ["no colour code", { kind: "garment", styleCode: "pace-tee" }],
    ["empty style code", { kind: "garment", styleCode: "", colourCode: "ember" }],
    ["style code of another style", { kind: "garment", styleCode: "other-tee", colourCode: "ember" }],
  ])("refuses a line material that is not a garment linked to the style: %s", (_n, material) => {
    expect(err(createProductionOrder(input({ material: material as NewProductionOrderInput["material"] }), ctx()))).toMatch(/garment linked to a style/);
  });

  it.each(["draft", "in-review", "rejected", "superseded", ""])("refuses a tech pack with status %j", (status) => {
    expect(err(createProductionOrder(input({ techPack: { id: "tp1", version: 3, status } }), ctx()))).toMatch(/tech pack has to be approved/);
  });

  it("refuses without an approved bulk sample", () => {
    expect(err(createProductionOrder(input({ bulkSampleApproved: false }), ctx()))).toMatch(/bulk sample/);
  });

  it("refuses a second order for the same PO line, but not for another line or another PO", () => {
    expect(err(createProductionOrder(input({ existing: [{ poId: "po1", poLineId: "l1", number: "PRD-000001" }] }), ctx()))).toMatch(/already has a production order/);
    expect(err(createProductionOrder(input({ existing: [{ poId: "po1", poLineId: "l2", number: "PRD-000001" }] }), ctx()))).toBeNull();
    expect(err(createProductionOrder(input({ existing: [{ poId: "po2", poLineId: "l1", number: "PRD-000001" }] }), ctx()))).toBeNull();
  });

  it("refuses a line id that is not on the PO", () => {
    expect(err(createProductionOrder(input({ poLineId: "nope" }), ctx()))).toMatch(/no such line/);
  });

  it("first order is PRD-000001, planned, pins tech pack id and version, no reports", () => {
    const r = createProductionOrder(input(), ctx());
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.number).toBe("PRD-000001");
    expect(r.patch.number.startsWith("PRD-")).toBe(true);
    expect(r.patch.status).toBe("planned");
    expect(r.patch.techPackId).toBe("tp1");
    expect(r.patch.techPackVersion).toBe(3);
    expect(r.patch.reports).toEqual([]);
    expect(r.patch.lateReasons).toEqual({});
    expect(r.patch.history).toHaveLength(1);
  });

  it("numbers after the highest PRD number, ignoring other prefixes", () => {
    const r = createProductionOrder(
      input({ existing: [{ poId: "a", poLineId: "a", number: "PRD-000009" }, { poId: "b", poLineId: "b", number: "PO-IN-000999" }] }),
      ctx(),
    );
    expect(r.ok && r.patch.number).toBe("PRD-000010");
  });

  it("does not mutate the input", () => {
    const i = deepFreeze(input());
    expect(() => createProductionOrder(i, ctx())).not.toThrow();
  });
});

describe("createProductionOrder - permissions (ADR-044)", () => {
  it.each(USER_ROLES.map((r) => [r] as const))("role %s", (role) => {
    const r = createProductionOrder(input(), ctx(role));
    if (role === "sourcing" || role === "founder") expect(r.ok).toBe(true);
    else expect(err(r)).toMatch(/Only sourcing or the founder/);
  });
  it("an inactive sourcing user has nothing", () => {
    expect(err(createProductionOrder(input(), inactiveCtx()))).toMatch(/Only sourcing or the founder/);
  });
});

// ---------------- AC2 sizes ----------------

describe("piecesFromRatio - AC2", () => {
  const qty = (r: ReturnType<typeof piecesFromRatio>, size: string) => (r.ok ? r.patch.find((p) => p.size === size)?.qty : undefined);
  const total = (r: ReturnType<typeof piecesFromRatio>) => (r.ok ? r.patch.reduce((s, p) => s + p.qty, 0) : NaN);

  it("1:2:2:1 over 100 gives 17/33/33/17 (largest remainder)", () => {
    const r = piecesFromRatio(
      [
        { size: "S", parts: 1 },
        { size: "M", parts: 2 },
        { size: "L", parts: 2 },
        { size: "XL", parts: 1 },
      ],
      100,
    );
    expect(r.ok && r.patch).toEqual([
      { size: "S", qty: 17 },
      { size: "M", qty: 33 },
      { size: "L", qty: 33 },
      { size: "XL", qty: 17 },
    ]);
  });

  it("ties go to the earlier size in XS..XXL, whatever the input order", () => {
    const ordered = piecesFromRatio([{ size: "S", parts: 1 }, { size: "M", parts: 1 }, { size: "L", parts: 1 }], 100);
    const shuffled = piecesFromRatio([{ size: "L", parts: 1 }, { size: "S", parts: 1 }, { size: "M", parts: 1 }], 100);
    for (const r of [ordered, shuffled]) {
      expect(qty(r, "S")).toBe(34);
      expect(qty(r, "M")).toBe(33);
      expect(qty(r, "L")).toBe(33);
    }
    const two = piecesFromRatio([{ size: "XXL", parts: 1 }, { size: "M", parts: 1 }, { size: "XS", parts: 1 }], 101);
    expect(qty(two, "XS")).toBe(34);
    expect(qty(two, "M")).toBe(34);
    expect(qty(two, "XXL")).toBe(33);
  });

  it("1 piece over all six sizes goes to XS", () => {
    const r = piecesFromRatio(["XXL", "XL", "L", "M", "S", "XS"].map((size) => ({ size: size as "XS", parts: 1 })), 1);
    expect(total(r)).toBe(1);
    expect(qty(r, "XS")).toBe(1);
  });

  it("1 piece with unequal parts goes to the biggest share, not the earliest size", () => {
    const r = piecesFromRatio([{ size: "S", parts: 1 }, { size: "M", parts: 3 }], 1);
    expect(qty(r, "M")).toBe(1);
    expect(qty(r, "S")).toBe(0);
  });

  it.each([7, 13, 97, 1000, 99_999, 1_000_003, 123_456_789])("sums to %i exactly over awkward ratios", (n) => {
    const r = piecesFromRatio(
      [
        { size: "XS", parts: 3 },
        { size: "S", parts: 7 },
        { size: "M", parts: 11 },
        { size: "L", parts: 13 },
        { size: "XL", parts: 1 },
        { size: "XXL", parts: 0.1 },
      ],
      n,
    );
    expect(total(r)).toBe(n);
    if (r.ok) for (const p of r.patch) expect(Number.isInteger(p.qty) && p.qty >= 0).toBe(true);
  });

  it("a zero-part size never gets a piece, even with leftovers", () => {
    const r = piecesFromRatio([{ size: "XS", parts: 0 }, { size: "S", parts: 1 }, { size: "M", parts: 1 }, { size: "L", parts: 1 }], 100);
    expect(qty(r, "XS")).toBe(0);
    expect(total(r)).toBe(100);
  });

  it("fractional parts split in proportion (1.5:1.5 == 1:1)", () => {
    const r = piecesFromRatio([{ size: "S", parts: 1.5 }, { size: "M", parts: 1.5 }], 11);
    expect(qty(r, "S")).toBe(6);
    expect(qty(r, "M")).toBe(5);
  });

  it("refuses all-zero parts and an empty list", () => {
    expect(err(piecesFromRatio([{ size: "S", parts: 0 }, { size: "M", parts: 0 }], 10))).toBeTruthy();
    expect(err(piecesFromRatio([], 10))).toBeTruthy();
  });

  it("refuses negative, NaN and infinite parts", () => {
    expect(err(piecesFromRatio([{ size: "S", parts: -1 }, { size: "M", parts: 3 }], 10))).toMatch(/negative/);
    expect(err(piecesFromRatio([{ size: "S", parts: Number.NaN }], 10))).toBeTruthy();
    expect(err(piecesFromRatio([{ size: "S", parts: Number.POSITIVE_INFINITY }], 10))).toBeTruthy();
  });

  it("refuses a size outside the style's sizes, and an unknown size", () => {
    expect(err(piecesFromRatio([{ size: "XL", parts: 1 }], 10, ["S", "M", "L"]))).toMatch(/XL/);
    expect(err(piecesFromRatio([{ size: "XXXL" as "XL", parts: 1 }], 10))).toMatch(/XXXL/);
  });

  it("refuses duplicate sizes", () => {
    expect(err(piecesFromRatio([{ size: "M", parts: 1 }, { size: "M", parts: 2 }], 10))).toMatch(/only once/);
  });

  it.each([0, -5, 2.5, Number.NaN])("refuses total %s", (t) => {
    expect(err(piecesFromRatio([{ size: "M", parts: 1 }], t))).toMatch(/whole number above zero/);
  });
});

describe("createProductionOrder - sizeRatio vs PO line qty (AC2)", () => {
  it.each([
    ["one short", [{ size: "S", qty: 30 }, { size: "M", qty: 49 }, { size: "L", qty: 20 }], /add up to 99/],
    ["one over", [{ size: "S", qty: 31 }, { size: "M", qty: 50 }, { size: "L", qty: 20 }], /add up to 101/],
    ["empty", [], /add up to 0/],
    ["negative", [{ size: "S", qty: -1 }, { size: "M", qty: 101 }], /whole numbers/],
    ["fractional", [{ size: "S", qty: 0.5 }, { size: "M", qty: 99.5 }], /whole numbers/],
    ["duplicate", [{ size: "M", qty: 50 }, { size: "M", qty: 50 }], /only once/],
    ["size not in style", [{ size: "XS", qty: 100 }], /XS/],
  ])("refuses %s", (_n, sizeRatio, msg) => {
    expect(err(createProductionOrder(input({ sizeRatio: sizeRatio as NewProductionOrderInput["sizeRatio"] }), ctx()))).toMatch(msg);
  });

  it("accepts an exact sum with a zero-qty size", () => {
    const r = createProductionOrder(input({ sizeRatio: [{ size: "S", qty: 0 }, { size: "M", qty: 100 }] }), ctx());
    expect(r.ok).toBe(true);
  });

  it("piecesFromRatio output feeds create without a sum error", () => {
    const pr = piecesFromRatio([{ size: "S", parts: 1 }, { size: "M", parts: 2 }, { size: "L", parts: 2 }], 100, ["S", "M", "L"]);
    expect(pr.ok).toBe(true);
    if (!pr.ok) return;
    expect(createProductionOrder(input({ sizeRatio: pr.patch }), ctx()).ok).toBe(true);
  });
});

// ---------------- AC3 plan ----------------

describe("defaultPlan - AC3 (local dates, month/year/leap)", () => {
  it("standard offsets in one month", () => {
    expect(defaultPlan("2027-01-31")).toEqual({ cut: "2027-01-10", stitch: "2027-01-21", finish: "2027-01-24", pack: "2027-01-28", final: "2027-01-29", exFactory: "2027-01-31" });
  });
  it("crosses the year boundary (2027-01-05)", () => {
    expect(defaultPlan("2027-01-05")).toEqual({ cut: "2026-12-15", stitch: "2026-12-26", finish: "2026-12-29", pack: "2027-01-02", final: "2027-01-03", exFactory: "2027-01-05" });
  });
  it("crosses a leap February (2028-03-01)", () => {
    expect(defaultPlan("2028-03-01")).toEqual({ cut: "2028-02-09", stitch: "2028-02-20", finish: "2028-02-23", pack: "2028-02-27", final: "2028-02-28", exFactory: "2028-03-01" });
  });
  it("crosses a non-leap February (2027-03-01)", () => {
    expect(defaultPlan("2027-03-01")).toEqual({ cut: "2027-02-08", stitch: "2027-02-19", finish: "2027-02-22", pack: "2027-02-26", final: "2027-02-27", exFactory: "2027-03-01" });
  });
  it("lands on 29 Feb in a leap year (2028-03-02 final)", () => {
    expect(defaultPlan("2028-03-02").final).toBe("2028-02-29");
  });
  it("a default plan has no problems", () => {
    for (const d of ["2027-01-05", "2028-03-01", "2026-12-20", "2030-12-31"]) expect(planProblems(defaultPlan(d))).toEqual([]);
  });
  it.each(["2026-02-30", "2027-02-29", "2026-13-01", "2026-2-3", "", "2026-12-13T00:00"])("throws one sentence for unreal %j", (d) => {
    expect(() => defaultPlan(d)).toThrow(/real date/);
  });
});

describe("planProblems - AC3", () => {
  const base = defaultPlan("2027-01-31");
  it("equal adjacent dates are fine (<=)", () => {
    expect(planProblems({ cut: "2027-01-20", stitch: "2027-01-20", finish: "2027-01-20", pack: "2027-01-20", final: "2027-01-20", exFactory: "2027-01-20" })).toEqual([]);
  });
  it("lists an unreal date", () => {
    const p = planProblems({ ...base, stitch: "2026-02-30" });
    expect(p).toContain("Stitch date is not a real date.");
  });
  it("lists each out-of-order pair, including final after ex-factory", () => {
    const p = planProblems({ ...base, cut: "2027-01-22", final: "2027-02-01" });
    expect(p).toHaveLength(2);
    expect(p.join(" ")).toMatch(/Cut cannot be after stitch/);
    expect(p.join(" ")).toMatch(/Final inspection cannot be after ex-factory/);
  });
  it("lists unreal and out-of-order problems together", () => {
    const p = planProblems({ ...base, exFactory: "nope", pack: "2027-01-20" });
    expect(p.some((s) => /Ex-factory date is not a real date/.test(s))).toBe(true);
    expect(p.some((s) => /Finish cannot be after pack/.test(s))).toBe(true);
  });
  it("create refuses a plan with a problem", () => {
    expect(err(createProductionOrder(input({ plan: { ...base, pack: "2027-02-30" } }), ctx()))).toMatch(/Pack date is not a real date/);
    expect(err(createProductionOrder(input({ plan: { ...base, stitch: "2027-01-01" } }), ctx()))).toMatch(/Cut cannot be after stitch/);
  });
});

// ---------------- AC4 stage reports ----------------

describe("addStageReport - AC4", () => {
  const r = (over: Partial<Parameters<typeof addStageReport>[1]> = {}) => ({ stage: "cut" as const, on: TODAY, in: 10, good: 9, rejected: 1, ...over });

  it("refuses an unknown stage", () => {
    expect(err(addStageReport(order(), r({ stage: "sew" as "cut" }), ctx(), TODAY))).toMatch(/cut, stitch, finish or pack/);
    expect(err(addStageReport(order(), r({ stage: "final" as "cut" }), ctx(), TODAY))).toBeTruthy();
  });

  it.each([
    ["negative in", { in: -1, good: 0, rejected: 0 }],
    ["negative good", { in: 1, good: -1, rejected: 0 }],
    ["fractional rejected", { in: 2, good: 1, rejected: 0.5 }],
    ["NaN in", { in: Number.NaN, good: 0, rejected: 0 }],
  ])("refuses %s", (_n, q) => {
    expect(err(addStageReport(order(), r(q), ctx(), TODAY))).toMatch(/whole numbers/);
  });

  it("good + rejected == in is fine, one more is refused", () => {
    expect(addStageReport(order(), r({ in: 10, good: 7, rejected: 3 }), ctx(), TODAY).ok).toBe(true);
    expect(err(addStageReport(order(), r({ in: 10, good: 8, rejected: 3 }), ctx(), TODAY))).toMatch(/Good plus rejected/);
  });

  it("a rejected-only report is accepted and adds nothing to the next stage's pool", () => {
    const a = addStageReport(order(), r({ in: 5, good: 0, rejected: 5 }), ctx(), TODAY);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    const o = order({ reports: a.patch.reports });
    expect(err(addStageReport(o, r({ stage: "stitch", in: 1, good: 1, rejected: 0 }), ctx(), TODAY))).toMatch(/Only 0 good pieces came out of cut/);
  });

  it("`on` today is fine, tomorrow refused, unreal refused", () => {
    expect(addStageReport(order(), r({ on: TODAY }), ctx(), TODAY).ok).toBe(true);
    expect(err(addStageReport(order(), r({ on: "2026-12-14" }), ctx(), TODAY))).toMatch(/future/);
    expect(err(addStageReport(order(), r({ on: "2026-02-30" }), ctx(), TODAY))).toMatch(/real date/);
    expect(err(addStageReport(order(), r({ on: "2026-12-13T09:00" }), ctx(), TODAY))).toMatch(/real date/);
    expect(err(addStageReport(order(), r({ on: "" }), ctx(), TODAY))).toMatch(/real date/);
  });

  it("future check holds across a year boundary", () => {
    expect(err(addStageReport(order(), r({ on: "2027-01-01" }), ctx(), "2026-12-31"))).toMatch(/future/);
    expect(addStageReport(order(), r({ on: "2026-12-31" }), ctx(), "2027-01-01").ok).toBe(true);
  });

  it("cut: cumulative in up to line qty with zero tolerance", () => {
    const o = order({ reports: [rep("cut", 60, 60), rep("cut", 30, 30)] });
    expect(addStageReport(o, r({ in: 10, good: 10, rejected: 0 }), ctx(), TODAY).ok).toBe(true);
    expect(err(addStageReport(o, r({ in: 11, good: 11, rejected: 0 }), ctx(), TODAY))).toMatch(/Cutting 101 pieces is more than the 100 allowed/);
  });

  it("cut: a report fine alone breaks the cumulative cap", () => {
    expect(addStageReport(order(), r({ in: 50, good: 50, rejected: 0 }), ctx(), TODAY).ok).toBe(true);
    const o = order({ reports: [rep("cut", 60, 60)] });
    expect(err(addStageReport(o, r({ in: 50, good: 50, rejected: 0 }), ctx(), TODAY))).toMatch(/Cutting 110/);
  });

  it("cut tolerance: 100 x 1.02 -> 102 allowed, 103 refused", () => {
    expect(addStageReport(order(), r({ in: 102, good: 102, rejected: 0 }), ctx(), TODAY, 0.02).ok).toBe(true);
    expect(err(addStageReport(order(), r({ in: 103, good: 103, rejected: 0 }), ctx(), TODAY, 0.02))).toMatch(/102 allowed/);
  });

  it("cut tolerance rounds down: 101 x 1.02 = 103.02 -> 103", () => {
    const o = order({ sizeRatio: [{ size: "S", qty: 50 }, { size: "M", qty: 51 }] });
    expect(addStageReport(o, r({ in: 103, good: 103, rejected: 0 }), ctx(), TODAY, 0.02).ok).toBe(true);
    expect(err(addStageReport(o, r({ in: 104, good: 104, rejected: 0 }), ctx(), TODAY, 0.02))).toMatch(/103 allowed/);
  });

  it("cut tolerance float noise does not lose a piece (100 x 1.15 = 114.999...)", () => {
    expect(addStageReport(order(), r({ in: 115, good: 115, rejected: 0 }), ctx(), TODAY, 0.15).ok).toBe(true);
    expect(addStageReport(order(), r({ in: 107, good: 107, rejected: 0 }), ctx(), TODAY, 0.07).ok).toBe(true);
  });

  it("a later stage reported before the earlier is refused", () => {
    expect(err(addStageReport(order(), r({ stage: "stitch", in: 1, good: 1, rejected: 0 }), ctx(), TODAY))).toMatch(/Only 0 good pieces came out of cut/);
    expect(err(addStageReport(order(), r({ stage: "pack", in: 1, good: 1, rejected: 0 }), ctx(), TODAY))).toMatch(/finish/);
  });

  it("stitch: cumulative in <= cumulative good of cut", () => {
    const o = order({ reports: [rep("cut", 30, 25, 5), rep("cut", 30, 25, 5), rep("stitch", 30, 30)] });
    expect(addStageReport(o, r({ stage: "stitch", in: 20, good: 20, rejected: 0 }), ctx(), TODAY).ok).toBe(true);
    expect(err(addStageReport(o, r({ stage: "stitch", in: 21, good: 21, rejected: 0 }), ctx(), TODAY))).toMatch(/Only 50 good pieces came out of cut, so stitch cannot take in 51/);
  });

  it("finish caps against stitch good, not cut good", () => {
    const o = order({ reports: [rep("cut", 100, 100), rep("stitch", 100, 40, 60)] });
    expect(addStageReport(o, r({ stage: "finish", in: 40, good: 40, rejected: 0 }), ctx(), TODAY).ok).toBe(true);
    expect(err(addStageReport(o, r({ stage: "finish", in: 41, good: 41, rejected: 0 }), ctx(), TODAY))).toMatch(/Only 40/);
  });

  it("after a stage is done, another report for it is refused; other stages go on", () => {
    const o = order({ reports: [rep("cut", 50, 50, 0, true)] });
    expect(err(addStageReport(o, r({ in: 1, good: 1, rejected: 0 }), ctx(), TODAY))).toMatch(/cut stage is already marked done/);
    expect(addStageReport(o, r({ stage: "stitch", in: 10, good: 10, rejected: 0 }), ctx(), TODAY).ok).toBe(true);
  });

  it("the done flag is stored only when set", () => {
    const a = addStageReport(order(), r({ done: true }), ctx(), TODAY);
    const b = addStageReport(order(), r({ done: false }), ctx(), TODAY);
    expect(a.ok && a.patch.reports[0].done).toBe(true);
    expect(b.ok && "done" in b.patch.reports[0]).toBe(false);
  });

  it("refused when the order is closed", () => {
    expect(err(addStageReport(order({ status: "closed" }), r(), ctx(), TODAY))).toMatch(/closed/);
  });

  it("first report -> in-production + movePoToInProduction; second -> false", () => {
    const a = addStageReport(order(), r(), ctx(), TODAY);
    expect(a.ok && a.patch.status).toBe("in-production");
    expect(a.ok && a.patch.movePoToInProduction).toBe(true);
    if (!a.ok) return;
    const o2 = order({ reports: a.patch.reports, status: a.patch.status, history: a.patch.history });
    const b = addStageReport(o2, r(), ctx(), TODAY);
    expect(b.ok && b.patch.status).toBe("in-production");
    expect(b.ok && b.patch.movePoToInProduction).toBe(false);
  });

  it("append-only and does not mutate the input order", () => {
    const o = deepFreeze(order({ reports: [rep("cut", 10, 10)], history: [] }));
    const a = addStageReport(o, r({ note: "  ok  " }), ctx(), TODAY);
    expect(a.ok).toBe(true);
    if (!a.ok) return;
    expect(o.reports).toHaveLength(1);
    expect(a.patch.reports).toHaveLength(2);
    expect(a.patch.reports[0]).toEqual(o.reports[0]);
    expect(a.patch.reports[1]).toMatchObject({ stage: "cut", on: TODAY, in: 10, good: 9, rejected: 1, note: "ok", by: "sourcing" });
    expect(a.patch.history).toHaveLength(1);
  });

  it("permissions: designer refused, founder ok, inactive refused", () => {
    expect(err(addStageReport(order(), r(), ctx("designer"), TODAY))).toMatch(/Only sourcing or the founder/);
    expect(addStageReport(order(), r(), ctx("founder"), TODAY).ok).toBe(true);
    expect(err(addStageReport(order(), r(), inactiveCtx(), TODAY))).toMatch(/Only sourcing or the founder/);
  });
});

// ---------------- AC5 fabricBy ----------------

describe("createProductionOrder - fabricBy (AC5)", () => {
  it.each(["enzi", "mixed"] as const)("%s refused with no components (undefined or empty)", (fabricBy) => {
    expect(err(createProductionOrder(input({ fabricBy, po: po({ components: undefined }) }), ctx()))).toMatch(/at least one material component/);
    expect(err(createProductionOrder(input({ fabricBy, po: po({ components: [] }) }), ctx()))).toMatch(/at least one material component/);
  });
  it.each(["enzi", "mixed"] as const)("%s ok with one component", (fabricBy) => {
    expect(createProductionOrder(input({ fabricBy }), ctx()).ok).toBe(true);
  });
  it("factory ok with no components", () => {
    expect(createProductionOrder(input({ fabricBy: "factory", po: po({ components: undefined }) }), ctx()).ok).toBe(true);
    expect(createProductionOrder(input({ fabricBy: "factory", po: po({ components: [] }) }), ctx()).ok).toBe(true);
  });
});

// ---------------- AC6 late ----------------

describe("lateStages - AC6", () => {
  it("past-due stages not done; due == today is not late; final is not a stage", () => {
    const l = lateStages(order(), TODAY);
    expect(l).toEqual([
      { stage: "cut", due: "2026-11-29", daysLate: 14 },
      { stage: "stitch", due: "2026-12-10", daysLate: 3 },
    ]);
  });
  it("a done stage is not late", () => {
    expect(lateStages(order({ reports: [rep("cut", 10, 10, 0, true)] }), TODAY).map((l) => l.stage)).toEqual(["stitch"]);
  });
  it("a stage with reports but not done is still late", () => {
    expect(lateStages(order({ reports: [rep("cut", 10, 10)] }), TODAY).map((l) => l.stage)).toContain("cut");
  });
  it("ex-factory late on an open order, with days across a month/year boundary", () => {
    const l = lateStages(order({ status: "in-production" }), "2027-01-02");
    expect(l.map((x) => x.stage)).toEqual(["cut", "stitch", "finish", "pack", "exFactory"]);
    expect(l.find((x) => x.stage === "exFactory")).toEqual({ stage: "exFactory", due: "2026-12-20", daysLate: 13 });
  });
  it("ex-factory due today is not late", () => {
    expect(lateStages(order(), "2026-12-20").map((x) => x.stage)).not.toContain("exFactory");
  });
  it("a CLOSED order has no late stages at all", () => {
    expect(lateStages(order({ status: "closed" }), "2027-02-01")).toEqual([]);
  });
  it("nothing late before the first due date", () => {
    expect(lateStages(order(), "2026-11-29")).toEqual([]);
  });
});

describe("recordStageLateReason - AC6", () => {
  it("records a reason for a late stage and keeps earlier reasons", () => {
    const o = deepFreeze(order({ lateReasons: { stitch: { reason: "transport", by: "x", at: "t" } } }));
    const r = recordStageLateReason(o, "cut", { reason: "material-delay" }, ctx(), TODAY);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.patch.lateReasons.cut).toEqual({ reason: "material-delay", by: "sourcing", at: ctx().at });
    expect(r.patch.lateReasons.stitch).toEqual(o.lateReasons.stitch);
    expect(r.patch.history).toHaveLength(1);
    expect(o.lateReasons.cut).toBeUndefined();
  });
  it("refuses a stage that is not late (due today, future, done)", () => {
    expect(err(recordStageLateReason(order(), "finish", { reason: "transport" }, ctx(), TODAY))).toMatch(/finish stage is not late/);
    expect(err(recordStageLateReason(order(), "pack", { reason: "transport" }, ctx(), TODAY))).toMatch(/not late/);
    expect(err(recordStageLateReason(order({ reports: [rep("cut", 1, 1, 0, true)] }), "cut", { reason: "transport" }, ctx(), TODAY))).toMatch(/not late/);
    expect(err(recordStageLateReason(order(), "exFactory", { reason: "transport" }, ctx(), TODAY))).toMatch(/Ex-factory is not late/);
  });
  it("accepts ex-factory when it is late", () => {
    expect(recordStageLateReason(order(), "exFactory", { reason: "supplier-capacity" }, ctx(), "2026-12-21").ok).toBe(true);
  });
  it("refuses a reason outside LATE_REASONS", () => {
    expect(err(recordStageLateReason(order(), "cut", { reason: "weather" as "other" }, ctx(), TODAY))).toMatch(/listed reasons/);
  });
  it("other needs a note; blank/whitespace refused; note is trimmed", () => {
    expect(err(recordStageLateReason(order(), "cut", { reason: "other" }, ctx(), TODAY))).toMatch(/Other/);
    expect(err(recordStageLateReason(order(), "cut", { reason: "other", note: "   " }, ctx(), TODAY))).toMatch(/Other/);
    const r = recordStageLateReason(order(), "cut", { reason: "other", note: "  power cut  " }, ctx(), TODAY);
    expect(r.ok && r.patch.lateReasons.cut.note).toBe("power cut");
  });
  it("refused on a closed order", () => {
    expect(recordStageLateReason(order({ status: "closed" }), "cut", { reason: "transport" }, ctx(), "2027-02-01").ok).toBe(false);
    expect(recordStageLateReason(order({ status: "closed" }), "exFactory", { reason: "transport" }, ctx(), "2027-02-01").ok).toBe(false);
  });
  it("permissions: qc refused, inactive refused", () => {
    expect(err(recordStageLateReason(order(), "cut", { reason: "transport" }, ctx("qc"), TODAY))).toMatch(/Only sourcing or the founder/);
    expect(err(recordStageLateReason(order(), "cut", { reason: "transport" }, inactiveCtx(), TODAY))).toMatch(/Only sourcing or the founder/);
  });
});

describe("wipByStage - AC6", () => {
  it("all four stages present at zero with no reports", () => {
    const z = { in: 0, good: 0, rejected: 0 };
    expect(wipByStage({ reports: [] })).toEqual({ cut: z, stitch: z, finish: z, pack: z });
  });
  it("totals across several reports per stage", () => {
    const w = wipByStage({ reports: [rep("cut", 60, 55, 5), rep("cut", 40, 38, 2, true), rep("stitch", 50, 48, 2), rep("pack", 0, 0, 0)] });
    expect(w.cut).toEqual({ in: 100, good: 93, rejected: 7 });
    expect(w.stitch).toEqual({ in: 50, good: 48, rejected: 2 });
    expect(w.finish).toEqual({ in: 0, good: 0, rejected: 0 });
    expect(w.pack).toEqual({ in: 0, good: 0, rejected: 0 });
  });
});
