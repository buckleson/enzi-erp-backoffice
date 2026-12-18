import { describe, expect, it } from "vitest";

import type { Actor } from "../procurement/requisition";
import {
  PlanSchema,
  ProductionOrderSchema,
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
  type StageReport,
} from "./order";
import { factoryScorecard } from "./scorecard";
import { STANDARD_STAGES, type StageDef } from "./stages";

const user: Actor = { id: "u1", name: "sourcing", role: "sourcing" };
const ctx = { user, at: "2026-12-10T10:00:00.000Z" };
const TODAY = "2026-12-13";
const EXF = "2027-01-31";

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object" && !Object.isFrozen(o)) {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

const def = (...names: string[]): StageDef[] => names.map((name) => ({ name, mode: "in-house" as const }));
const ALT_NAMES = ["cut", "embroidery", "stitch", "finish", "pack"];
const ALT = def(...ALT_NAMES);

const baseStyle = () => ({ id: "st1", code: "pace-tee", sizes: ["S", "M"] as ("S" | "M")[] });

const input = (over: Partial<NewProductionOrderInput> = {}): NewProductionOrderInput => ({
  po: {
    id: "po1",
    number: "PO-IN-000224",
    kind: "job-work",
    status: "confirmed",
    components: [{ materialId: "fab", qtyPerUnit: 1.2, uom: "m" }],
    lines: [{ id: "l1", materialId: "gar", qty: 100, uom: "pcs", rate: 10, taxPct: 5, tolerancePct: 0, dueDate: EXF, receivedQty: 0, invoicedQty: 0 }],
  },
  poLineId: "l1",
  material: { kind: "garment", styleCode: "pace-tee", colourCode: "ember" },
  style: { ...baseStyle(), altStages: { name: "With embroidery", stages: ALT } },
  techPack: { id: "tp1", version: 2, status: "approved" },
  bulkSampleApproved: true,
  fabricBy: "enzi",
  sizeRatio: [
    { size: "S", qty: 40 },
    { size: "M", qty: 60 },
  ],
  plan: defaultPlan(EXF),
  existing: [],
  ...over,
});

const made = (over: Partial<NewProductionOrderInput> = {}): ProductionOrder => {
  const r = createProductionOrder(input(over), ctx);
  if (!r.ok) throw new Error(r.error);
  return { id: "prd1", createdAt: "t", updatedAt: "t", ...r.patch };
};
const stdOrder = () => made();
const legacyOf = (o: ProductionOrder): ProductionOrder => {
  const { stages: _drop, ...rest } = o;
  return rest;
};
const altOrder = () => made({ stageList: "alternate", plan: defaultPlan(EXF, ALT) });
const withList = (stages: StageDef[], name = "Alt") =>
  made({ stageList: "alternate", style: { ...baseStyle(), altStages: { name, stages } }, plan: defaultPlan(EXF, stages) });

const refused = (r: { ok: boolean; error?: string }) => (r.ok ? null : r.error);
const rep = (stage: string, inn: number, good: number, over = {}) => ({ stage, on: "2026-12-05", in: inn, good, rejected: inn - good, ...over });
const apply = (o: ProductionOrder, ...reports: ReturnType<typeof rep>[]) => {
  for (const r of reports) {
    const p = addStageReport(o, r, ctx, TODAY);
    if (!p.ok) throw new Error(p.error);
    const { movePoToInProduction: _m, ...patch } = p.patch;
    o = { ...o, ...patch };
  }
  return o;
};
/** A stored report, written directly (for scorecard / late checks independent of addStageReport). */
const raw = (stage: string, inn: number, rejected: number, extra: Partial<StageReport> = {}): StageReport => ({
  stage,
  on: "2027-01-20",
  in: inn,
  good: inn - rejected,
  rejected,
  note: "",
  by: "x",
  at: "t",
  ...extra,
});

const dayNum = (d: string) => {
  const [y, m, dd] = d.split("-").map(Number);
  return Date.UTC(y, m - 1, dd) / 86_400_000;
};

// ---------------------------------------------------------------- Standard, byte for byte

describe("Standard behaviour is unchanged (ADR-048 carried over)", () => {
  it("a Standard order stores a plain copy of the Standard list, not the shared constant", () => {
    const o = stdOrder();
    expect(o.stages).toEqual([
      { name: "cut", mode: "in-house" },
      { name: "stitch", mode: "in-house" },
      { name: "finish", mode: "in-house" },
      { name: "pack", mode: "in-house" },
    ]);
    expect(o.stages).not.toBe(STANDARD_STAGES);
    o.stages!.forEach((s, i) => expect(s).not.toBe(STANDARD_STAGES[i]));
    expect(STAGES).toEqual(["cut", "stitch", "finish", "pack"]);
  });

  it("explicit stageList 'standard' equals the default", () => {
    expect(made({ stageList: "standard" })).toEqual(stdOrder());
  });

  it("defaultPlan keeps ADR-048 offsets and key order, with or without the Standard list given", () => {
    const want = { cut: "2027-01-10", stitch: "2027-01-21", finish: "2027-01-24", pack: "2027-01-28", final: "2027-01-29", exFactory: EXF };
    expect(defaultPlan(EXF)).toEqual(want);
    expect(Object.keys(defaultPlan(EXF))).toEqual(["cut", "stitch", "finish", "pack", "final", "exFactory"]);
    expect(defaultPlan(EXF, STANDARD_STAGES)).toEqual(want);
    expect(defaultPlan(EXF, def("cut", "stitch", "finish", "pack"))).toEqual(want);
  });

  it("the Standard names with minutes or a job-work mode are not Standard, so they spread evenly", () => {
    const withMinutes = def("cut", "stitch", "finish", "pack").map((s) => ({ ...s, minutes: 5 }));
    // 21, 15, 9, 3 days before.
    expect(defaultPlan(EXF, withMinutes)).toEqual({ cut: "2027-01-10", stitch: "2027-01-16", finish: "2027-01-22", pack: "2027-01-28", final: "2027-01-29", exFactory: EXF });
    const jobWork: StageDef[] = [...def("cut"), { name: "stitch", mode: "job-work" }, ...def("finish", "pack")];
    expect(defaultPlan(EXF, jobWork).stitch).toBe("2027-01-16");
  });

  it("an unreal ex-factory date still throws the same sentence on any list", () => {
    expect(() => defaultPlan("2027-02-30")).toThrow("Give the ex-factory date as a real date, YYYY-MM-DD.");
    expect(() => defaultPlan("2027-02-30", ALT)).toThrow("Give the ex-factory date as a real date, YYYY-MM-DD.");
  });

  it("planProblems texts for Standard are unchanged", () => {
    const p = defaultPlan(EXF);
    expect(planProblems(p)).toEqual([]);
    expect(planProblems({ ...p, cut: "2027-02-30" })).toEqual(["Cut date is not a real date."]);
    expect(planProblems({ ...p, cut: "2027-01-22" })).toEqual(["Cut cannot be after stitch."]);
    expect(planProblems({ ...p, pack: "2027-01-30" })).toEqual(["Pack cannot be after final inspection."]);
    expect(planProblems({ ...p, final: "2027-02-01" })).toEqual(["Final inspection cannot be after ex-factory."]);
    expect(planProblems({ ...p, final: "x" })).toEqual(["Final inspection date is not a real date."]);
    expect(planProblems({ ...p, exFactory: "" })).toEqual(["Ex-factory date is not a real date."]);
    expect(planProblems({ ...p, stitch: "2027-01-25" })).toEqual(["Stitch cannot be after finish."]);
    expect(planProblems({ ...p, final: "x" }, STANDARD_STAGES)).toEqual(planProblems({ ...p, final: "x" }));
  });

  it("every Standard refusal sentence is unchanged", () => {
    const o = stdOrder();
    expect(refused(addStageReport(o, rep("dyeing", 1, 1), ctx, TODAY))).toBe("Choose cut, stitch, finish or pack.");
    expect(refused(addStageReport(o, rep("cut", 101, 101), ctx, TODAY))).toBe("Cutting 101 pieces is more than the 100 allowed for this order.");
    expect(refused(addStageReport(o, rep("cut", 103, 103), ctx, TODAY, 0.02))).toBe("Cutting 103 pieces is more than the 102 allowed for this order.");
    expect(refused(addStageReport(o, rep("stitch", 1, 1), ctx, TODAY))).toBe("Only 0 good pieces came out of cut, so stitch cannot take in 1.");
    const cut = apply(o, rep("cut", 100, 98));
    expect(refused(addStageReport(cut, rep("stitch", 99, 99), ctx, TODAY))).toBe("Only 98 good pieces came out of cut, so stitch cannot take in 99.");
    expect(cut.history.at(-1)!.text).toBe("sourcing reported cut: 98 good, 2 rejected of 100.");
    expect(refused(recordStageLateReason(o, "stitch", { reason: "other", note: "x" }, ctx, TODAY))).toBe("The stitch stage is not late, so there is no reason to record.");
    expect(refused(recordStageLateReason(o, "exFactory", { reason: "other", note: "x" }, ctx, TODAY))).toBe("Ex-factory is not late, so there is no reason to record.");
  });

  it("a legacy order without stages gives exactly the same results as one with the Standard list", () => {
    const std = stdOrder();
    const legacy = legacyOf(std);
    expect("stages" in legacy).toBe(false);
    const undef = { ...std, stages: undefined };
    for (const o of [legacy, undef]) {
      for (const r of [rep("dyeing", 1, 1), rep("cut", 101, 101), rep("cut", 100, 98), rep("stitch", 1, 1), rep("embroidery", 1, 1)]) {
        expect(addStageReport(o, r, ctx, TODAY)).toEqual(addStageReport(std, r, ctx, TODAY));
      }
      expect(wipByStage(o)).toEqual(wipByStage(std));
      expect(Object.keys(wipByStage(o))).toEqual([...STAGES]);
      for (const day of [TODAY, "2027-01-15", "2027-01-25", "2027-02-05"]) expect(lateStages(o, day)).toEqual(lateStages(std, day));
      for (const s of ["cut", "stitch", "pack", "exFactory", "embroidery"]) {
        expect(recordStageLateReason(o, s, { reason: "other", note: "n" }, ctx, "2027-02-05")).toEqual(recordStageLateReason(std, s, { reason: "other", note: "n" }, ctx, "2027-02-05"));
      }
    }
    const worked = apply(std, rep("cut", 100, 98), rep("stitch", 98, 95, { done: true }));
    expect(wipByStage(legacyOf(worked))).toEqual(wipByStage(worked));
    expect(lateStages(legacyOf(worked), "2027-02-05")).toEqual(lateStages(worked, "2027-02-05"));
  });

  it("legacy and Standard orders give the same scorecard", () => {
    const a = { ...apply(stdOrder(), rep("cut", 100, 90), rep("stitch", 90, 85)), id: "a" };
    const b = { ...stdOrder(), id: "b", reports: [raw("cut", 100, 4), raw("pack", 90, 1, { done: true, on: "2027-02-03" })] };
    const sc = (orders: ProductionOrder[]) =>
      factoryScorecard({ suppliers: [{ id: "s1", name: "F" }], purchaseOrders: [{ id: "po1", supplierId: "s1" }], productionOrders: orders, inspections: [], today: "2027-02-10" });
    expect(sc([legacyOf(a), legacyOf(b)])).toEqual(sc([a, b]));
    expect(sc([a, b])[0]).toMatchObject({ rejectionPct: 10, onTimePct: 0, avgDaysLate: 6.5 });
  });
});

// ---------------------------------------------------------------- Alternate list

describe("alternate list cut / embroidery / stitch / finish / pack", () => {
  it("the copied list and plan are the chosen ones", () => {
    const o = altOrder();
    expect(o.stages!.map((s) => s.name)).toEqual(ALT_NAMES);
    expect(o.plan).toEqual(defaultPlan(EXF, ALT));
  });

  it("caps chain through embroidery: each stage up to the previous stage's good, cumulatively", () => {
    let o = apply(altOrder(), rep("cut", 100, 95));
    expect(refused(addStageReport(o, rep("stitch", 1, 1), ctx, TODAY))).toBe("Only 0 good pieces came out of embroidery, so stitch cannot take in 1.");
    o = apply(o, rep("embroidery", 50, 50));
    o = apply(o, rep("embroidery", 45, 40)); // 95 in = exactly cut's good
    expect(refused(addStageReport(o, rep("embroidery", 1, 1), ctx, TODAY))).toBe("Only 95 good pieces came out of cut, so embroidery cannot take in 96.");
    o = apply(o, rep("stitch", 90, 90)); // exactly embroidery's good
    expect(refused(addStageReport(o, rep("stitch", 1, 1), ctx, TODAY))).toBe("Only 90 good pieces came out of embroidery, so stitch cannot take in 91.");
    expect(refused(addStageReport(o, rep("finish", 91, 91), ctx, TODAY))).toBe("Only 90 good pieces came out of stitch, so finish cannot take in 91.");
    expect(apply(o, rep("finish", 90, 90), rep("pack", 90, 90, { done: true })).reports).toHaveLength(6);
  });

  it("cut first on the alternate list still says 'Cutting'", () => {
    expect(refused(addStageReport(altOrder(), rep("cut", 101, 101), ctx, TODAY))).toBe("Cutting 101 pieces is more than the 100 allowed for this order.");
  });

  describe("a first stage that is not cut", () => {
    const sewPack = def("sew", "pack");
    it("is capped at planned x (1 + tolerance): exactly the cap passes, cap + 1 is refused", () => {
      const o = withList(sewPack);
      expect(addStageReport(o, rep("sew", 105, 105), ctx, TODAY, 0.05).ok).toBe(true);
      expect(refused(addStageReport(o, rep("sew", 106, 106), ctx, TODAY, 0.05))).toBe("Sew taking in 106 pieces is more than the 105 allowed for this order.");
      expect(addStageReport(o, rep("sew", 100, 100), ctx, TODAY).ok).toBe(true);
      expect(refused(addStageReport(o, rep("sew", 101, 101), ctx, TODAY))).toBe("Sew taking in 101 pieces is more than the 100 allowed for this order.");
    });
    it("counts the cap across reports", () => {
      const o = apply(withList(sewPack), rep("sew", 60, 60));
      expect(addStageReport(o, rep("sew", 42, 42), ctx, TODAY, 0.02).ok).toBe(true);
      expect(refused(addStageReport(o, rep("sew", 43, 43), ctx, TODAY, 0.02))).toBe("Sew taking in 103 pieces is more than the 102 allowed for this order.");
    });
    it("labels a multi-word first stage with its first letter capitalised", () => {
      expect(refused(addStageReport(withList(def("hand work", "pack")), rep("hand work", 101, 101), ctx, TODAY))).toBe(
        "Hand work taking in 101 pieces is more than the 100 allowed for this order.",
      );
    });
    it("when cut is second, cut is capped by the first stage's good, not by planned", () => {
      const o = apply(withList(def("print", "cut")), rep("print", 100, 80));
      expect(refused(addStageReport(o, rep("cut", 81, 81), ctx, TODAY))).toBe("Only 80 good pieces came out of print, so cut cannot take in 81.");
    });
  });

  it("refuses a stage not in the list with a sentence listing the order's stages", () => {
    const o = altOrder();
    for (const s of ["dyeing", "final", "exFactory", "Cut", "embroidery "]) {
      expect(refused(addStageReport(o, rep(s, 1, 1), ctx, TODAY))).toBe("Choose cut, embroidery, stitch, finish or pack.");
    }
    expect(refused(addStageReport(withList(def("sew")), rep("cut", 1, 1), ctx, TODAY))).toBe("Choose sew.");
    expect(refused(addStageReport(withList(def("sew", "pack")), rep("cut", 1, 1), ctx, TODAY))).toBe("Choose sew or pack.");
  });

  it("wipByStage has the order's keys only, in list order, zeros when unreported", () => {
    const o = apply(altOrder(), rep("cut", 100, 98), rep("embroidery", 98, 90));
    const w = wipByStage(o);
    expect(Object.keys(w)).toEqual(ALT_NAMES);
    expect(w.embroidery).toEqual({ in: 98, good: 90, rejected: 8 });
    expect(w.pack).toEqual({ in: 0, good: 0, rejected: 0 });
    expect(Object.keys(wipByStage(withList(def("sew", "pack"))))).toEqual(["sew", "pack"]);
    expect(wipByStage(withList(def("sew", "pack")))).not.toHaveProperty("cut");
  });

  it("lateStages covers embroidery and drops it once done", () => {
    const o = altOrder(); // cut 01-10, embroidery 01-14, stitch 01-19
    expect(lateStages(o, "2027-01-14").map((l) => l.stage)).toEqual(["cut"]);
    expect(lateStages(o, "2027-01-15")).toEqual([
      { stage: "cut", due: "2027-01-10", daysLate: 5 },
      { stage: "embroidery", due: "2027-01-14", daysLate: 1 },
    ]);
    const done = { ...o, reports: [raw("cut", 100, 0, { done: true }), raw("embroidery", 100, 0, { done: true })] };
    expect(lateStages(done, "2027-01-20").map((l) => l.stage)).toEqual(["stitch"]);
    expect(lateStages({ ...o, status: "closed" }, "2027-03-01")).toEqual([]);
  });

  it("a late reason on embroidery is recorded; a stage outside the list is not late", () => {
    const o = altOrder();
    const r = recordStageLateReason(o, "embroidery", { reason: "other", note: "thread" }, ctx, "2027-01-15");
    if (!r.ok) throw new Error(r.error);
    expect(Object.keys(r.patch.lateReasons)).toEqual(["embroidery"]);
    expect(r.patch.history.at(-1)!.text).toMatch(/^Late embroidery: .*\(thread\)$/);
    expect(refused(recordStageLateReason(o, "embroidery", { reason: "other", note: "x" }, ctx, "2027-01-14"))).toBe("The embroidery stage is not late, so there is no reason to record.");
    const sewOnly = withList(def("sew"));
    expect(refused(recordStageLateReason(sewOnly, "cut", { reason: "other", note: "x" }, ctx, "2027-02-10"))).toBe("The cut stage is not late, so there is no reason to record.");
  });

  it("a one-stage list works end to end", () => {
    const one = def("sew");
    expect(defaultPlan(EXF, one)).toEqual({ sew: "2027-01-28", final: "2027-01-29", exFactory: EXF });
    let o = withList(one);
    expect(o.stages).toEqual(one);
    o = apply(o, rep("sew", 100, 97, { done: true }));
    expect(wipByStage(o)).toEqual({ sew: { in: 100, good: 97, rejected: 3 } });
    expect(lateStages(o, "2027-02-01").map((l) => l.stage)).toEqual(["exFactory"]);
    expect(refused(addStageReport(o, rep("sew", 1, 1), ctx, TODAY))).toBe("The sew stage is already marked done.");
  });
});

// ---------------------------------------------------------------- defaultPlan spread

describe("defaultPlan on non-Standard lists", () => {
  const TEN = def("cut", "fuse", "print", "embroidery", "stitch", "wash", "press", "finish", "check", "pack");

  it("a 10-stage list: 21, 19, ..., 3 days before ex-factory", () => {
    const p = defaultPlan(EXF, TEN);
    expect(TEN.map((s) => dayNum(EXF) - dayNum(p[s.name]))).toEqual([21, 19, 17, 15, 13, 11, 9, 7, 5, 3]);
    expect(p.final).toBe("2027-01-29");
    expect(Object.keys(p)).toEqual([...TEN.map((s) => s.name), "final", "exFactory"]);
    expect(planProblems(p, TEN)).toEqual([]);
  });

  it("for n = 1..10 offsets are whole days, start at 21, end at 3, never go backwards, and sit before final", () => {
    for (let n = 1; n <= 10; n++) {
      const list = TEN.slice(0, n);
      const p = defaultPlan(EXF, list);
      const offs = list.map((s) => dayNum(EXF) - dayNum(p[s.name]));
      offs.forEach((d) => expect(Number.isInteger(d)).toBe(true));
      if (n === 1) expect(offs).toEqual([3]);
      else {
        expect(offs[0]).toBe(21);
        expect(offs[n - 1]).toBe(3);
      }
      for (let k = 1; k < n; k++) expect(offs[k]).toBeLessThanOrEqual(offs[k - 1]);
      expect(Math.min(...offs)).toBeGreaterThan(2);
      expect(planProblems(p, list)).toEqual([]);
    }
  });

  it("spreads 2, 3 and 7 stages per R10 rounding", () => {
    const off = (list: StageDef[]) => {
      const p = defaultPlan(EXF, list);
      return list.map((s) => dayNum(EXF) - dayNum(p[s.name]));
    };
    expect(off(def("a", "b"))).toEqual([21, 3]);
    expect(off(def("a", "b", "c"))).toEqual([21, 12, 3]);
    expect(off(def("a", "b", "c", "d", "e", "f", "g"))).toEqual([21, 18, 15, 12, 9, 6, 3]);
  });

  it("counts back across a year end", () => {
    expect(defaultPlan("2027-01-05", ALT)).toMatchObject({ cut: "2026-12-15", embroidery: "2026-12-19", pack: "2027-01-02", final: "2027-01-03" });
  });
});

// ---------------------------------------------------------------- plans

describe("plans against a stage list", () => {
  it("reports every missing stage date in list order, then final and ex-factory", () => {
    const p: Record<string, string> = { ...defaultPlan(EXF, ALT) };
    delete p.finish;
    delete p.embroidery;
    p.exFactory = "soon";
    expect(planProblems(p as never, ALT)).toEqual(["Embroidery date is not a real date.", "Finish date is not a real date.", "Ex-factory date is not a real date."]);
  });

  it("checks order along the list, including the new stage", () => {
    const p = defaultPlan(EXF, ALT);
    expect(planProblems({ ...p, embroidery: "2027-01-20" }, ALT)).toEqual(["Embroidery cannot be after stitch."]);
    expect(planProblems({ ...p, embroidery: "2027-01-09" }, ALT)).toEqual(["Cut cannot be after embroidery."]);
    expect(planProblems({ ...p, pack: "2027-01-30" }, ALT)).toEqual(["Pack cannot be after final inspection."]);
  });

  it("a plan made for the Standard list is refused for the alternate list on create", () => {
    expect(refused(createProductionOrder(input({ stageList: "alternate", plan: defaultPlan(EXF) }), ctx))).toBe("Embroidery date is not a real date.");
  });

  it("extra plan keys outside the list are ignored by the checks and dropped on create", () => {
    const sewPack = def("sew", "pack");
    const listed = defaultPlan(EXF, sewPack);
    const plan = { ...listed, embroidery: "2027-03-01", cut: "2026-01-01" };
    expect(planProblems(plan, sewPack)).toEqual([]);
    const o = made({ stageList: "alternate", style: { ...baseStyle(), altStages: { name: "Alt", stages: sewPack } }, plan });
    expect(o.plan).toEqual(listed);
    expect(Object.keys(o.plan).sort()).toEqual(["exFactory", "final", "pack", "sew"]);
    expect(plan).toHaveProperty("embroidery"); // the input is not changed
    expect(lateStages(o, "2027-01-20").map((l) => l.stage)).toEqual(["sew"]);
    expect(ProductionOrderSchema.safeParse(o).success).toBe(true);
  });

  it("a plan with a junk extra key still creates an order that ProductionOrderSchema parses", () => {
    const std = made({ plan: { ...defaultPlan(EXF), junk: "soon" } });
    expect(std.plan).toEqual(defaultPlan(EXF));
    expect(ProductionOrderSchema.safeParse(std).success).toBe(true);
    const alt = made({ stageList: "alternate", plan: { ...defaultPlan(EXF, ALT), junk: "soon", other: 7 as unknown as string } });
    expect(alt.plan).toEqual(defaultPlan(EXF, ALT));
    expect(ProductionOrderSchema.safeParse(alt).success).toBe(true);
  });

  it("PlanSchema: final and exFactory are required; every extra key must be a YYYY-MM-DD string", () => {
    const ok = defaultPlan(EXF, ALT);
    expect(PlanSchema.safeParse(ok).success).toBe(true);
    expect(PlanSchema.safeParse(defaultPlan(EXF)).success).toBe(true);
    expect(PlanSchema.safeParse({ final: "2027-01-29", exFactory: EXF }).success).toBe(true);
    expect(PlanSchema.safeParse({ ...ok, embroidery: "soon" }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...ok, embroidery: 20270114 }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...ok, embroidery: null }).success).toBe(false);
    expect(PlanSchema.safeParse({ ...ok, embroidery: "2027-1-14" }).success).toBe(false);
    const { final: _f, ...noFinal } = ok;
    expect(PlanSchema.safeParse(noFinal).success).toBe(false);
    const { exFactory: _e, ...noExf } = ok;
    expect(PlanSchema.safeParse(noExf).success).toBe(false);
    // The schema checks the shape only; planProblems catches an unreal day.
    expect(PlanSchema.safeParse({ ...ok, embroidery: "2027-02-30" }).success).toBe(true);
    expect(planProblems({ ...ok, embroidery: "2027-02-30" }, ALT)).toEqual(["Embroidery date is not a real date."]);
  });

  it("ProductionOrderSchema accepts the stored alternate and legacy orders and refuses an empty or bad list", () => {
    const o = altOrder();
    expect(ProductionOrderSchema.safeParse(o).success).toBe(true);
    expect(ProductionOrderSchema.safeParse(legacyOf(stdOrder())).success).toBe(true);
    expect(ProductionOrderSchema.safeParse({ ...o, stages: [] }).success).toBe(false);
    expect(ProductionOrderSchema.safeParse({ ...o, stages: [{ name: "Embroidery", mode: "in-house" }] }).success).toBe(false);
    expect(ProductionOrderSchema.safeParse({ ...o, reports: [raw("", 1, 0)] }).success).toBe(false);
  });
});

// ---------------------------------------------------------------- order isolation

describe("order isolation", () => {
  it("an order's stages stay frozen after the style's list is edited later", () => {
    const altStages = { name: "With embroidery", stages: def(...ALT_NAMES) };
    const style = { ...baseStyle(), altStages };
    const o = made({ stageList: "alternate", style, plan: defaultPlan(EXF, ALT) });
    altStages.stages[1].name = "print";
    altStages.stages[1].mode = "job-work";
    altStages.stages.push({ name: "wash", mode: "in-house" });
    altStages.stages.splice(0, 1);
    expect(o.stages!.map((s) => s.name)).toEqual(ALT_NAMES);
    expect(o.stages!.every((s) => s.mode === "in-house")).toBe(true);
    expect(refused(addStageReport(o, rep("print", 1, 1), ctx, TODAY))).toBe("Choose cut, embroidery, stitch, finish or pack.");
  });

  it("a custom default list on the style is copied for a Standard pick", () => {
    const own = def("cut", "stitch", "pack");
    const o = made({ stageList: "standard", style: { ...baseStyle(), stages: own }, plan: defaultPlan(EXF, own) });
    expect(o.stages).toEqual(own);
    expect(o.stages).not.toBe(own);
    own[0].name = "fuse";
    expect(o.stages![0].name).toBe("cut");
  });

  it("changing one order's stages touches neither another order nor STANDARD_STAGES", () => {
    const a = altOrder();
    const b = altOrder();
    const s1 = stdOrder();
    const s2 = stdOrder();
    expect(a.stages![0]).not.toBe(b.stages![0]);
    a.stages![1].name = "print";
    a.stages!.push({ name: "wash", mode: "in-house" });
    s1.stages![0].name = "fuse";
    s1.stages!.pop();
    expect(b.stages!.map((s) => s.name)).toEqual(ALT_NAMES);
    expect(s2.stages!.map((s) => s.name)).toEqual([...STAGES]);
    expect(STANDARD_STAGES.map((s) => s.name)).toEqual([...STAGES]);
    expect(STAGES).toEqual(["cut", "stitch", "finish", "pack"]);
    expect(ALT.map((s) => s.name)).toEqual(ALT_NAMES);
  });
});

// ---------------------------------------------------------------- alternate on a style with none

describe("alternate request on a style without one", () => {
  it("is refused with the exact sentence, before the plan is checked", () => {
    const style = baseStyle();
    expect(refused(createProductionOrder(input({ stageList: "alternate", style }), ctx))).toBe("This style has no alternate stage list.");
    expect(refused(createProductionOrder(input({ stageList: "alternate", style, plan: defaultPlan(EXF, ALT) }), ctx))).toBe("This style has no alternate stage list.");
    expect(refused(createProductionOrder(input({ stageList: "alternate", style: { ...style, altStages: undefined } }), ctx))).toBe("This style has no alternate stage list.");
    expect(refused(createProductionOrder(input({ stageList: "alternate", style: { ...style, stages: def("cut", "pack") } }), ctx))).toBe("This style has no alternate stage list.");
  });

  it("Standard on a style with no lists at all still works", () => {
    expect(made({ style: baseStyle() }).stages!.map((s) => s.name)).toEqual([...STAGES]);
  });
});

// ---------------------------------------------------------------- scorecard

describe("scorecard on stage lists", () => {
  const sc = (orders: ProductionOrder[], today = "2027-02-10") =>
    factoryScorecard({ suppliers: [{ id: "s1", name: "F" }], purchaseOrders: [{ id: "po1", supplierId: "s1" }], productionOrders: orders, inspections: [], today })[0];

  it("mixes Standard and alternate orders for one factory", () => {
    const std = { ...stdOrder(), id: "a", reports: [raw("cut", 100, 6), raw("stitch", 94, 4), raw("pack", 90, 0, { done: true, on: "2027-01-30" })] };
    const alt = { ...altOrder(), id: "b", reports: [raw("cut", 100, 5), raw("embroidery", 95, 15), raw("pack", 80, 0, { done: true, on: "2027-02-04" })] };
    expect(sc([std, alt])).toMatchObject({ orders: 2, rejectionPct: 15, onTimePct: 50, avgDaysLate: 4 });
  });

  it("sums rejects across every stage of the list, embroidery included", () => {
    const o = { ...altOrder(), reports: [raw("cut", 100, 1), raw("embroidery", 99, 4), raw("stitch", 95, 3), raw("finish", 92, 2), raw("pack", 90, 5)] };
    expect(sc([o]).rejectionPct).toBe(15);
  });

  it("'cut in' is the first stage's in, whatever its name or where cut sits", () => {
    const sewPack = { ...withList(def("sew", "pack")), reports: [raw("sew", 50, 5)] };
    expect(sc([sewPack]).rejectionPct).toBe(10);
    const printCut = { ...withList(def("print", "cut")), reports: [raw("print", 100, 10), raw("cut", 90, 0)] };
    expect(sc([printCut]).rejectionPct).toBe(10);
    const nothing = withList(def("sew", "pack"));
    expect(sc([nothing]).rejectionPct).toBeNull();
  });

  it("packed means the last stage is done, whatever its name", () => {
    const press = (reports: StageReport[]) => ({ ...withList(def("cut", "stitch", "press")), reports });
    expect(sc([press([raw("press", 90, 0, { done: true, on: "2027-01-30" })])])).toMatchObject({ onTimePct: 100, avgDaysLate: 0 });
    expect(sc([press([raw("press", 90, 0, { done: true, on: "2027-02-03" })])])).toMatchObject({ onTimePct: 0, avgDaysLate: 3 });
    // A press report without done is not packed: counted late until today.
    expect(sc([press([raw("press", 90, 0, { on: "2027-01-30" })])])).toMatchObject({ onTimePct: 0, avgDaysLate: 10 });
    // A stray "pack" done report on a list ending in press does not count as packed.
    expect(sc([press([raw("pack", 90, 0, { done: true, on: "2027-01-30" })])])).toMatchObject({ onTimePct: 0, avgDaysLate: 10 });
    // An earlier stage done is not packed either.
    expect(sc([press([raw("stitch", 90, 0, { done: true, on: "2027-01-30" })])])).toMatchObject({ onTimePct: 0, avgDaysLate: 10 });
  });

  it("only the last stage matters for packed; the latest done day wins", () => {
    const o = { ...altOrder(), reports: [raw("pack", 40, 0, { done: true, on: "2027-01-29" }), raw("pack", 40, 0, { done: true, on: "2027-02-02" })] };
    expect(sc([o])).toMatchObject({ onTimePct: 0, avgDaysLate: 2 });
  });

  it("a one-stage list packs on its only stage; not yet due is left out", () => {
    const o = { ...withList(def("sew")), reports: [raw("sew", 100, 2, { done: true, on: "2027-01-31" })] };
    expect(sc([o])).toMatchObject({ onTimePct: 100, rejectionPct: 2 });
    expect(sc([withList(def("sew"))], "2027-01-31").onTimePct).toBeNull();
  });
});

// ---------------------------------------------------------------- purity

describe("purity: deep-frozen inputs", () => {
  it("nothing mutates its input", () => {
    const inp = deepFreeze(input({ stageList: "alternate", plan: defaultPlan(EXF, ALT) }));
    const c = createProductionOrder(inp, ctx);
    if (!c.ok) throw new Error(c.error);
    expect(Object.isFrozen(c.patch.stages)).toBe(false);

    const o = deepFreeze({ id: "p", createdAt: "t", updatedAt: "t", ...c.patch, reports: [raw("cut", 100, 2, { on: "2026-12-05" })] } as ProductionOrder);
    expect(() => addStageReport(o, deepFreeze(rep("embroidery", 98, 90)), ctx, TODAY)).not.toThrow();
    expect(addStageReport(o, rep("embroidery", 98, 90), ctx, TODAY).ok).toBe(true);
    expect(() => wipByStage(o)).not.toThrow();
    expect(() => lateStages(o, "2027-02-10")).not.toThrow();
    expect(recordStageLateReason(o, "embroidery", { reason: "other", note: "n" }, ctx, "2027-02-10").ok).toBe(true);
    expect(() => defaultPlan(EXF, deepFreeze(def("a", "b")))).not.toThrow();
    expect(planProblems(deepFreeze({ ...defaultPlan(EXF, ALT) }), deepFreeze(def(...ALT_NAMES)))).toEqual([]);
    const legacy = deepFreeze(legacyOf(stdOrder()));
    expect(addStageReport(legacy, rep("cut", 10, 10), ctx, TODAY).ok).toBe(true);
    expect(() =>
      factoryScorecard(
        deepFreeze({ suppliers: [{ id: "s1", name: "F" }], purchaseOrders: [{ id: "po1", supplierId: "s1" }], productionOrders: [o, legacy], inspections: [], today: "2027-02-10" }),
      ),
    ).not.toThrow();
  });
});
