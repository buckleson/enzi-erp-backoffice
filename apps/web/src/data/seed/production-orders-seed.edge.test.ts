// S5.11 edges: the production-order seed is valid, sits on real job-work lines, and its stage reports obey the flow rules (AC 4).
import { STAGES, ProductionOrderSchema, planProblems, wipByStage } from "@enzi/domain/production/order";
import { PurchaseOrderSchema, isJobWork } from "@enzi/domain/procurement/purchase-order";
import { bulkSampleApproved } from "@enzi/domain/procurement/sample";
import { TechPackSchema } from "@enzi/domain/production/tech-pack";

import pos from "./buying/purchase-orders.json";
import receipts from "./buying/receipts.json";
import samples from "./buying/samples.json";
import seed from "./making/production-orders.json";
import packs from "./making/tech-packs.json";
import materials from "./materials.json";
import styles from "./stock/styles.json";

const STAMP = { createdAt: "2026-12-01T00:00:00.000Z", updatedAt: "2026-12-01T00:00:00.000Z" };
const orders = seed.map((o) => ProductionOrderSchema.parse({ ...o, ...STAMP }));
const allPos = pos.map((p) => PurchaseOrderSchema.parse({ ...p, ...STAMP }));
const allPacks = packs.map((t) => TechPackSchema.parse({ ...t, ...STAMP }));
const poOf = (id: string) => allPos.find((p) => p.id === id)!;
const lineOf = (poId: string, lineId: string) => poOf(poId).lines.find((l) => l.id === lineId)!;

describe("production-order seed (AC 4)", () => {
  it("has the four agreed orders on the agreed POs, ids and numbers unique", () => {
    expect(orders.map((o) => [o.id, o.number, poOf(o.poId).number])).toEqual([
      ["prd-000001", "PRD-000001", "PO-IN-000224"],
      ["prd-000002", "PRD-000002", "PO-IN-000223"],
      ["prd-000003", "PRD-000003", "PO-IN-000225"],
      ["prd-000004", "PRD-000004", "PO-SG-000011"],
    ]);
    expect(new Set(orders.map((o) => o.number)).size).toBe(orders.length);
    expect(new Set(orders.map((o) => `${o.poId}|${o.poLineId}`)).size).toBe(orders.length);
  });

  it("every order points at a real job-work line, and PO-IN-000222 is the only job-work PO left unplanned", () => {
    for (const o of orders) {
      expect(isJobWork(poOf(o.poId)), o.id).toBe(true);
      expect(lineOf(o.poId, o.poLineId), o.id).toBeDefined();
    }
    const planned = new Set(orders.map((o) => o.poId));
    expect(allPos.filter((p) => isJobWork(p) && !planned.has(p.id)).map((p) => p.number)).toEqual(["PO-IN-000222"]);
  });

  it("prd-000001: cut done, stitch under way and late on 13 Dec 2026", () => {
    const o = orders.find((x) => x.id === "prd-000001")!;
    expect(o.reports.some((r) => r.stage === "cut" && r.done)).toBe(true);
    expect(o.reports.some((r) => r.stage === "stitch" && r.done)).toBe(false);
    expect(o.plan.stitch < "2026-12-13").toBe(true);
  });

  it("prd-000002, 000003 and 000004 have every stage done; prd-000004 is closed on a closed PO", () => {
    for (const id of ["prd-000002", "prd-000003", "prd-000004"]) {
      const o = orders.find((x) => x.id === id)!;
      for (const s of STAGES) expect(o.reports.some((r) => r.stage === s && r.done), `${id} ${s}`).toBe(true);
    }
    const o4 = orders.find((x) => x.id === "prd-000004")!;
    expect(o4.status).toBe("closed");
    expect(poOf(o4.poId)).toMatchObject({ status: "closed", supplierId: "sup-lanka", companyId: "co-sg" });
  });

  it("PO-SG-000011 is received in full by the posted GRN-000019, sizes adding up to the line", () => {
    const po = poOf("po-sg-000011");
    const grn = receipts.find((r) => r.number === "GRN-000019")!;
    expect(grn).toMatchObject({ poId: "po-sg-000011", status: "posted" });
    expect(new Set(receipts.map((r) => r.number)).size).toBe(receipts.length);
    for (const l of grn.lines) {
      const line = po.lines.find((x) => x.id === l.poLineId)!;
      expect(l.qty).toBe(line.receivedQty);
      const sizes = "sizes" in l ? l.sizes : [];
      expect(sizes.reduce((n, s) => n + s.qty, 0)).toBe(l.qty);
    }
  });

  it("each report has good + rejected ≤ in, and each stage takes in no more than the previous stage's good", () => {
    for (const o of orders) {
      for (const r of o.reports) expect(r.good + r.rejected, `${o.id} ${r.stage}`).toBeLessThanOrEqual(r.in);
      const wip = wipByStage(o);
      for (let i = 1; i < STAGES.length; i++) expect(wip[STAGES[i]].in, `${o.id} ${STAGES[i]}`).toBeLessThanOrEqual(wip[STAGES[i - 1]].good);
    }
  });

  it("sizeRatio sums to the PO line qty and uses only the style's sizes, each once", () => {
    for (const o of orders) {
      const style = styles.find((s) => s.id === o.styleId)!;
      expect(o.sizeRatio.reduce((n, r) => n + r.qty, 0), o.id).toBe(lineOf(o.poId, o.poLineId).qty);
      for (const r of o.sizeRatio) expect(style.sizes, `${o.id} ${r.size}`).toContain(r.size);
      expect(new Set(o.sizeRatio.map((r) => r.size)).size).toBe(o.sizeRatio.length);
    }
  });

  it("style and colour match the line's garment material", () => {
    for (const o of orders) {
      const mat = materials.find((m) => m.id === lineOf(o.poId, o.poLineId).materialId)!;
      const style = styles.find((s) => s.id === o.styleId)!;
      expect(mat.kind, o.id).toBe("garment");
      expect(mat.styleCode, o.id).toBe(style.code);
      expect(mat.colourCode, o.id).toBe(o.colourCode);
    }
  });

  it("the pinned tech pack exists, is approved, is for the order's style and its version is the pinned one", () => {
    for (const o of orders) {
      const tp = allPacks.find((t) => t.id === o.techPackId);
      expect(tp, o.id).toBeDefined();
      expect(tp).toMatchObject({ status: "approved", styleId: o.styleId, version: o.techPackVersion });
    }
  });

  it("a bulk (PP) sample is approved for the garment at the pinned version (223, 224, 225 and the Lanka run)", () => {
    const smp = samples as unknown as Parameters<typeof bulkSampleApproved>[0];
    for (const o of orders) {
      const matId = lineOf(o.poId, o.poLineId).materialId;
      expect(bulkSampleApproved(smp, matId, o.techPackVersion), `${o.id} ${matId}`).toBe(true);
    }
  });

  it("plans have no problems and fabricBy agrees with the PO components", () => {
    for (const o of orders) {
      expect(planProblems(o.plan), o.id).toEqual([]);
      const hasComponents = (poOf(o.poId).components?.length ?? 0) > 0;
      expect(o.fabricBy === "factory", o.id).toBe(!hasComponents);
    }
  });
});
