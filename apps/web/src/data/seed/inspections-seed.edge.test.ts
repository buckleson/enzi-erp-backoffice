// S5.13 edges: the inspection seed parses, its round chains are sound, and every recorded result is what the AQL plan gives (AC 5).
import { PurchaseOrderSchema } from "@enzi/domain/procurement/purchase-order";
import {
  InspectionSchema,
  aqlPlan,
  finalPassedQty,
  missingForRecord,
  suggestResult,
  type Inspection,
} from "@enzi/domain/production/inspection";
import { ProductionOrderSchema } from "@enzi/domain/production/order";
import { TechPackSchema } from "@enzi/domain/production/tech-pack";

import { inspectionRepo } from "@/src/modules/making/inspections/data";

import pos from "./buying/purchase-orders.json";
import locations from "./locations.json";
import seed from "./making/inspections.json";
import orderSeed from "./making/production-orders.json";
import packs from "./making/tech-packs.json";
import suppliers from "./suppliers.json";

const STAMP = { createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
const all: Inspection[] = seed.map((s) => InspectionSchema.parse({ ...s, ...STAMP }));
const orders = orderSeed.map((o) => ProductionOrderSchema.parse({ ...o, ...STAMP }));
const allPos = pos.map((p) => PurchaseOrderSchema.parse({ ...p, ...STAMP }));
const allPacks = packs.map((t) => TechPackSchema.parse({ ...t, ...STAMP }));
const byId = (id: string) => all.find((i) => i.id === id)!;
/** The POMs of the tech pack pinned on the inspection's production order; none for a PO inspection. */
const pomsOf = (i: Inspection) => {
  const order = orders.find((o) => o.id === i.productionOrderId);
  return order ? allPacks.find((t) => t.id === order.techPackId)!.poms : [];
};
const factoryOf = (poId: string) => suppliers.find((s) => s.id === allPos.find((p) => p.id === poId)!.supplierId)?.locationId;
const TODAY = "2026-12-13";

describe("inspection seed parses (AC 5)", () => {
  it("every row passes InspectionSchema, ids are ins-000001..7 and numbers match the id", () => {
    expect(all.map((i) => i.id)).toEqual(["ins-000001", "ins-000002", "ins-000003", "ins-000004", "ins-000005", "ins-000006", "ins-000007"]);
    for (const i of all) expect(i.number, i.id).toBe(i.id.toUpperCase());
    expect(new Set(all.map((i) => i.number)).size).toBe(all.length);
  });

  it("the local repository loads all seven rows through its schema", async () => {
    localStorage.clear();
    expect((await inspectionRepo.list({ pageSize: 100 })).items).toHaveLength(7);
  });

  it("each row targets exactly one of a production order or a PO, both real, at a real place", () => {
    for (const i of all) {
      expect(!!i.productionOrderId !== !!i.poId, i.id).toBe(true);
      if (i.productionOrderId) expect(orders.some((o) => o.id === i.productionOrderId), i.id).toBe(true);
      if (i.poId) expect(allPos.some((p) => p.id === i.poId), i.id).toBe(true);
      expect(locations.some((l) => l.id === i.locationId), i.id).toBe(true);
    }
  });
});

describe("the AC 5 rows, exactly", () => {
  it.each([
    ["ins-000001", "prd-000002", "final", 1, "passed", undefined, 800],
    ["ins-000002", "prd-000003", "final", 1, "failed", "rework", 600],
    ["ins-000003", "prd-000003", "final", 2, "passed", undefined, 600],
    ["ins-000004", "prd-000001", "inline", 1, "failed", "rework", undefined],
    ["ins-000005", "prd-000001", "inline", 2, "planned", undefined, undefined],
    ["ins-000006", "prd-000004", "final", 1, "passed", undefined, 400],
  ] as const)("%s is %s %s round %i %s %s lot %s", (id, prd, kind, round, status, outcome, lot) => {
    const i = byId(id);
    expect([i.productionOrderId, i.kind, i.round, i.status, i.outcome]).toEqual([prd, kind, round, status, outcome]);
    if (lot !== undefined) expect(i.lotSize).toBe(lot);
  });

  it("ins-000003 follows ins-000002 and ins-000005 follows ins-000004", () => {
    expect(byId("ins-000003").previousId).toBe("ins-000002");
    expect(byId("ins-000005").previousId).toBe("ins-000004");
  });

  it("ins-000007 is a planned mill inspection at loc-shree on a PO and is overdue on 13 Dec 2026", () => {
    const i = byId("ins-000007");
    expect([i.kind, i.status, i.locationId, i.round]).toEqual(["mill", "planned", "loc-shree", 1]);
    expect(i.poId).toBeDefined();
    expect(i.plannedOn < TODAY).toBe(true);
  });

  it("a final inspection of a production order sits at the factory of its PO supplier, with the order's pieces as lot", () => {
    for (const i of all.filter((x) => x.kind === "final" && x.productionOrderId)) {
      const order = orders.find((o) => o.id === i.productionOrderId)!;
      expect(i.locationId, i.id).toBe(factoryOf(order.poId));
      expect(i.lotSize, i.id).toBe(order.sizeRatio.reduce((s, r) => s + r.qty, 0));
    }
  });
});

describe("round chains (AC 3, AC 5)", () => {
  it("every previousId points at an earlier failed-rework round of the same lot, one round up", () => {
    for (const i of all.filter((x) => x.previousId)) {
      const prev = all.find((x) => x.id === i.previousId);
      expect(prev, i.id).toBeDefined();
      expect([prev!.status, prev!.outcome], i.id).toEqual(["failed", "rework"]);
      expect(i.round, i.id).toBe(prev!.round + 1);
      expect([i.kind, i.locationId, i.productionOrderId, i.poId, i.lotSize], i.id).toEqual([prev!.kind, prev!.locationId, prev!.productionOrderId, prev!.poId, prev!.lotSize]);
      expect(i.plannedOn > prev!.plannedOn, i.id).toBe(true);
    }
  });

  it("round 1 rows have no previousId and round >= 2 rows always have one", () => {
    for (const i of all) expect(i.round === 1 ? i.previousId === undefined : i.previousId !== undefined, i.id).toBe(true);
  });

  it("no inspection has two later rounds and no failed row is followed unless it was sent to rework", () => {
    for (const i of all) {
      const later = all.filter((x) => x.previousId === i.id);
      expect(later.length, i.id).toBeLessThanOrEqual(1);
      if (later.length) expect(i.outcome, i.id).toBe("rework");
    }
  });
});

describe("recorded results agree with their own evidence (AC 2, AC 5)", () => {
  const recorded = all.filter((i) => i.status !== "planned");

  it("each recorded status equals suggestResult of its own defects and measurements against the pinned POMs", () => {
    for (const i of recorded) expect(suggestResult(i, i, pomsOf(i)), i.id).toBe(i.status);
  });

  it("nothing is missing for any recorded row: evidence, defect photos, every POM measured, outcome iff failed", () => {
    for (const i of recorded) expect(missingForRecord(i, i, pomsOf(i)), i.id).toEqual([]);
  });

  it("every measurement names a POM of the pinned pack and a size that pack grades", () => {
    for (const i of recorded) {
      const poms = pomsOf(i);
      for (const m of i.measurements) {
        const pom = poms.find((p) => p.code === m.pomCode);
        expect(pom, `${i.id} ${m.pomCode}`).toBeDefined();
        expect(Object.hasOwn(pom!.values, m.size), `${i.id} ${m.pomCode} ${m.size}`).toBe(true);
      }
    }
  });

  it("every major or critical defect carries a photo and every recorded row has evidence", () => {
    for (const i of recorded) {
      expect(i.evidence.length, i.id).toBeGreaterThan(0);
      for (const d of i.defects) if (d.class !== "minor") expect(d.photo, `${i.id} ${d.description}`).toBeDefined();
    }
  });

  it("the outcome is set only on failed rows and the last history line names the result", () => {
    for (const i of all) {
      expect(i.outcome !== undefined, i.id).toBe(i.status === "failed");
      if (i.status === "passed") expect(i.history.at(-1)?.text, i.id).toMatch(/recorded the result: passed\.$/);
      if (i.status === "failed") expect(i.history.at(-1)?.text, i.id).toMatch(new RegExp(`recorded the result: failed, ${i.outcome}\\.$`));
    }
  });

  it("planned rows carry no defects, measurements, evidence or outcome", () => {
    for (const i of all.filter((x) => x.status === "planned")) {
      expect([i.defects, i.measurements, i.evidence, i.outcome], i.id).toEqual([[], [], [], undefined]);
      expect(aqlPlan(i.lotSize), i.id).not.toBeNull();
    }
  });
});

describe("finalPassedQty over the seed (feeds the job-work receipt rule)", () => {
  it.each([
    ["prd-000002", 800],
    ["prd-000003", 600],
    ["prd-000004", 400],
    ["prd-000001", 0],
    ["prd-missing", 0],
  ] as const)("%s has %i pieces passed in final", (prd, qty) => {
    expect(finalPassedQty(prd, all)).toBe(qty);
  });

  it("prd-000003 counts its chain once, by the passed round 2, not 600 + 600", () => {
    expect(finalPassedQty("prd-000003", all.filter((i) => i.id !== "ins-000003"))).toBe(0);
  });
});
