import { describe, expect, it } from "vitest";

import type { Actor } from "../procurement/requisition";
import { closeOut, consumptionPlan, type CloseOutInput } from "./close-out";
import { defaultPlan, type ProductionOrder } from "./order";

const user = (role: Actor["role"]): Actor => ({ id: `u-${role}`, name: role, role });
const ctx = (role: Actor["role"] = "sourcing") => ({ user: user(role), at: "2026-12-10T10:00:00.000Z" });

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
  techPackVersion: 2,
  fabricBy: "enzi",
  sizeRatio: [{ size: "M", qty: 100 }],
  plan: defaultPlan("2026-12-20"),
  reports: [],
  lateReasons: {},
  status: "in-production",
  history: [],
  ...over,
});

const techPack = {
  bom: [
    { materialId: "fab", qtyPerGarment: 1.2, uom: "m" },
    { materialId: "btn", qtyPerGarment: 4, uom: "pcs", colourCode: "ember" },
    { materialId: "zip", qtyPerGarment: 1, uom: "pcs", colourCode: "sky" },
  ],
};

describe("consumptionPlan", () => {
  const base = { order: order(), techPack, receivedGood: 95, issuedByMaterial: { fab: 120, btn: 300 }, fabricBy: "enzi" as const };

  it("makes one row per BOM material of the colour, defaulting consumed to planned capped at issued", () => {
    const rows = consumptionPlan(base);
    expect(rows.map((r) => r.materialId)).toEqual(["fab", "btn"]);
    expect(rows[0]).toMatchObject({ planned: 114, issued: 120, consumed: 114, leftover: 6, variancePct: 0, supplier: "enzi" });
    expect(rows[1]).toMatchObject({ planned: 380, issued: 300, consumed: 300, leftover: 0, variancePct: -21.1 });
  });

  it("uses entered consumption for variance", () => {
    const rows = consumptionPlan({ ...base, consumedByMaterial: { fab: 119.7 } });
    expect(rows[0]).toMatchObject({ consumed: 119.7, leftover: 0.3, variancePct: 5 });
  });

  it("gives null variance when nothing is planned", () => {
    expect(consumptionPlan({ ...base, receivedGood: 0 })[0].variancePct).toBeNull();
  });

  it("shows factory-bought fabric as the factory's, issued 0", () => {
    const rows = consumptionPlan({ ...base, fabricBy: "factory", fabricIds: ["fab"] });
    expect(rows[0]).toMatchObject({ supplier: "factory", issued: 0, leftover: 0 });
    expect(rows[1].supplier).toBe("enzi");
  });
});

describe("closeOut", () => {
  const input = (over: Partial<CloseOutInput> = {}): CloseOutInput => ({
    order: order(),
    rows: [
      { materialId: "fab", consumed: 114.0004 },
      { materialId: "btn", consumed: 0 },
    ],
    finalPassedQty: 95,
    receivedGood: 95,
    plan: consumptionPlan({ order: order(), techPack, receivedGood: 95, issuedByMaterial: { fab: 120, btn: 300 }, fabricBy: "enzi" }),
    onHandAtFactory: { fab: 120, btn: 300 },
    factoryLocationId: "loc-f",
    ownerId: "enzi",
    ctx: ctx(),
    ...over,
  });
  const error = (i: CloseOutInput) => {
    const r = closeOut(i);
    return r.ok ? null : r.error;
  };

  it("closes and emits a consumption movement only for consumed above zero", () => {
    const r = closeOut(input());
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.movements).toHaveLength(1);
    expect(r.patch.movements[0]).toMatchObject({ kind: "consumption", skuId: "fab", locationId: "loc-f", qty: -114, refId: "prd1" });
    expect(r.patch.patch).toMatchObject({ status: "closed", closeOut: { closedBy: "sourcing", closedAt: "2026-12-10T10:00:00.000Z" } });
    expect(r.patch.patch.history).toHaveLength(1);
  });

  it("refuses each broken rule", () => {
    expect(error(input({ ctx: ctx("designer") }))).toMatch(/Only sourcing/);
    expect(error(input({ order: order({ status: "closed" }) }))).toMatch(/already closed/);
    expect(error(input({ finalPassedQty: 0 }))).toMatch(/final inspection/);
    expect(error(input({ receivedGood: 0 }))).toMatch(/received/);
    expect(error(input({ rows: [{ materialId: "fab", consumed: -1 }] }))).toMatch(/zero or more/);
    expect(error(input({ rows: [{ materialId: "fab", consumed: NaN }] }))).toMatch(/zero or more/);
    expect(error(input({ rows: [{ materialId: "fab", consumed: 120.5 }] }))).toMatch(/more than the 120/);
    expect(error(input({ rows: [{ materialId: "xyz", consumed: 1 }], onHandAtFactory: { xyz: 5 } }))).toMatch(/not a material/);
    expect(error(input({ onHandAtFactory: {} , rows: [{ materialId: "fab", consumed: 1 }] }))).toMatch(/more than the 0/);
    const factoryPlan = consumptionPlan({ order: order(), techPack, receivedGood: 95, issuedByMaterial: {}, fabricBy: "factory", fabricIds: ["fab"] });
    expect(error(input({ plan: factoryPlan, rows: [{ materialId: "fab", consumed: 1 }] }))).toMatch(/bought by the factory/);
  });

  it("names the material in a refusal when given a name lookup", () => {
    const rows = [{ materialId: "fab", consumed: 999 }];
    expect(error(input({ rows, materialName: () => "Single jersey" }))).toMatch(/^Single jersey: 999/);
    expect(error(input({ rows }))).toMatch(/^fab: 999/);
  });
});
