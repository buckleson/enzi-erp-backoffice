import { describe, expect, it } from "vitest";

import type { Actor } from "../procurement/requisition";
import {
  PlanSchema,
  STAGES,
  addStageReport,
  createProductionOrder,
  defaultPlan,
  lateStages,
  planProblems,
  recordStageLateReason,
  wipByStage,
  type NewProductionOrderInput,
  type ProductionOrder,
} from "./order";
import { factoryScorecard } from "./scorecard";
import type { StageDef } from "./stages";

const user: Actor = { id: "u1", name: "sourcing", role: "sourcing" };
const ctx = { user, at: "2026-12-10T10:00:00.000Z" };
const TODAY = "2026-12-13";

const def = (...names: string[]): StageDef[] => names.map((name) => ({ name, mode: "in-house" as const }));
const ALT = def("cut", "embroidery", "stitch", "finish", "pack");

const input = (over: Partial<NewProductionOrderInput> = {}): NewProductionOrderInput => ({
  po: {
    id: "po1",
    number: "PO-IN-000224",
    kind: "job-work",
    status: "confirmed",
    components: [{ materialId: "fab", qtyPerUnit: 1.2, uom: "m" }],
    lines: [{ id: "l1", materialId: "gar", qty: 100, uom: "pcs", rate: 10, taxPct: 5, tolerancePct: 0, dueDate: "2027-01-31", receivedQty: 0, invoicedQty: 0 }],
  },
  poLineId: "l1",
  material: { kind: "garment", styleCode: "pace-tee", colourCode: "ember" },
  style: { id: "st1", code: "pace-tee", sizes: ["S", "M"], altStages: { name: "With embroidery", stages: ALT } },
  techPack: { id: "tp1", version: 2, status: "approved" },
  bulkSampleApproved: true,
  fabricBy: "enzi",
  sizeRatio: [
    { size: "S", qty: 40 },
    { size: "M", qty: 60 },
  ],
  plan: defaultPlan("2027-01-31", ALT),
  existing: [],
  ...over,
});

const made = (over: Partial<NewProductionOrderInput> = {}): ProductionOrder => {
  const r = createProductionOrder(input(over), ctx);
  if (!r.ok) throw new Error(r.error);
  return { id: "prd1", createdAt: "t", updatedAt: "t", ...r.patch };
};
const altOrder = () => made({ stageList: "alternate" });
const refused = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);
const rep = (stage: string, inn: number, good: number, over = {}) => ({ stage, on: "2026-12-05", in: inn, good, rejected: inn - good, ...over });

describe("defaultPlan on a stage list", () => {
  it("pins the five-stage example", () => {
    expect(defaultPlan("2027-01-31", ALT)).toEqual({
      cut: "2027-01-10",
      embroidery: "2027-01-14",
      stitch: "2027-01-19",
      finish: "2027-01-23",
      pack: "2027-01-28",
      final: "2027-01-29",
      exFactory: "2027-01-31",
    });
  });
  it("keeps the ADR-048 offsets for Standard", () => {
    expect(defaultPlan("2027-01-31")).toEqual({ cut: "2027-01-10", stitch: "2027-01-21", finish: "2027-01-24", pack: "2027-01-28", final: "2027-01-29", exFactory: "2027-01-31" });
  });
  it("a one-stage list sits 3 days before ex-factory", () => {
    expect(defaultPlan("2027-01-31", def("sew"))).toEqual({ sew: "2027-01-28", final: "2027-01-29", exFactory: "2027-01-31" });
  });
  it("PlanSchema accepts extra stage dates", () => {
    expect(PlanSchema.safeParse(defaultPlan("2027-01-31", ALT)).success).toBe(true);
  });
  it("planProblems names the missing embroidery date", () => {
    const plan = defaultPlan("2027-01-31", ALT);
    delete plan.embroidery;
    expect(planProblems(plan, ALT)).toContain("Embroidery date is not a real date.");
    expect(planProblems(plan)).toEqual([]);
  });
});

describe("createProductionOrder copies the list", () => {
  it("copies the alternate list", () => {
    expect(altOrder().stages?.map((s) => s.name)).toEqual(["cut", "embroidery", "stitch", "finish", "pack"]);
  });
  it("defaults to Standard", () => {
    expect(made({ plan: defaultPlan("2027-01-31") }).stages?.map((s) => s.name)).toEqual([...STAGES]);
  });
  it("refuses an alternate the style does not have", () => {
    const r = createProductionOrder(input({ stageList: "alternate", style: { id: "st1", code: "pace-tee", sizes: ["S", "M"] } }), ctx);
    expect(refused(r)).toBe("This style has no alternate stage list.");
  });
  it("checks the plan against the chosen list", () => {
    const r = createProductionOrder(input({ stageList: "alternate", plan: defaultPlan("2027-01-31") }), ctx);
    expect(refused(r)).toBe("Embroidery date is not a real date.");
  });
});

describe("stage rules on the alternate list", () => {
  it("embroidery takes in at most cut's good, stitch at most embroidery's good", () => {
    let o = altOrder();
    const step = (r: ReturnType<typeof addStageReport>) => {
      if (!r.ok) throw new Error(r.error);
      o = { ...o, ...r.patch };
    };
    step(addStageReport(o, rep("cut", 100, 98), ctx, TODAY));
    expect(refused(addStageReport(o, rep("embroidery", 99, 99), ctx, TODAY))).toBe("Only 98 good pieces came out of cut, so embroidery cannot take in 99.");
    step(addStageReport(o, rep("embroidery", 90, 80), ctx, TODAY));
    expect(refused(addStageReport(o, rep("stitch", 81, 81), ctx, TODAY))).toBe("Only 80 good pieces came out of embroidery, so stitch cannot take in 81.");
    expect(Object.keys(wipByStage(o))).toEqual(["cut", "embroidery", "stitch", "finish", "pack"]);
    expect(wipByStage(o).embroidery).toEqual({ in: 90, good: 80, rejected: 10 });
  });
  it("refuses a stage that is not in the list", () => {
    expect(refused(addStageReport(altOrder(), rep("dyeing", 1, 1), ctx, TODAY))).toBe("Choose cut, embroidery, stitch, finish or pack.");
  });
  it("Standard orders and legacy orders (no stages) keep the old sentence", () => {
    const legacy = { ...made({ plan: defaultPlan("2027-01-31") }), stages: undefined };
    expect(refused(addStageReport(legacy, rep("dyeing", 1, 1), ctx, TODAY))).toBe("Choose cut, stitch, finish or pack.");
    expect(Object.keys(wipByStage(legacy))).toEqual([...STAGES]);
  });
  it("a first stage that is not cut says '<Label> taking in'", () => {
    const o = made({ stageList: "alternate", style: { id: "st1", code: "pace-tee", sizes: ["S", "M"], altStages: { name: "Sew first", stages: def("sew", "pack") } }, plan: defaultPlan("2027-01-31", def("sew", "pack")) });
    expect(refused(addStageReport(o, rep("sew", 101, 101), ctx, TODAY))).toBe("Sew taking in 101 pieces is more than the 100 allowed for this order.");
  });
  it("a late embroidery stage can be recorded", () => {
    const o = altOrder();
    const late = lateStages(o, "2027-01-20").map((l) => l.stage);
    expect(late).toEqual(["cut", "embroidery", "stitch", ...[]]);
    const r = recordStageLateReason(o, "embroidery", { reason: "other", note: "thread" }, ctx, "2027-01-20");
    expect(r.ok).toBe(true);
    expect(refused(recordStageLateReason(o, "pack", { reason: "other", note: "x" }, ctx, "2027-01-20"))).toBe("The pack stage is not late, so there is no reason to record.");
  });
  it("a one-stage list works end to end", () => {
    const one = def("sew");
    const o = made({ stageList: "alternate", style: { id: "st1", code: "pace-tee", sizes: ["S", "M"], altStages: { name: "Sew only", stages: one } }, plan: defaultPlan("2027-01-31", one) });
    expect(Object.keys(wipByStage(o))).toEqual(["sew"]);
    expect(lateStages(o, "2027-02-01").map((l) => l.stage)).toEqual(["sew", "exFactory"]);
  });
});

describe("scorecard on a stage list", () => {
  it("counts the first stage's in and every stage's rejects", () => {
    let o = altOrder();
    for (const r of [rep("cut", 100, 90), rep("embroidery", 90, 85)]) {
      const p = addStageReport(o, r, ctx, TODAY);
      if (!p.ok) throw new Error(p.error);
      o = { ...o, ...p.patch };
    }
    const rows = factoryScorecard({
      suppliers: [{ id: "s1", name: "F" }],
      purchaseOrders: [{ id: "po1", supplierId: "s1" }],
      productionOrders: [o],
      inspections: [],
      today: TODAY,
    });
    expect(rows[0].rejectionPct).toBe(15);
  });
});
