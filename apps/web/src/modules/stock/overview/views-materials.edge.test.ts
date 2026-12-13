// S5.4 edges (ADR-047): fabric, trim and packaging now sit in the ledger under `mat-` ids; garment stock views must ignore them.
import type { Material } from "@enzi/domain";
import { balances, type Movement } from "@enzi/domain/stock/ledger";
import { skusOf, type Style } from "@enzi/domain/product/style";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import materials from "@/src/data/seed/materials.json";
import styles from "@/src/data/seed/stock/styles.json";
import { ageingRows, onHandRows, stockOuts, valuationRows } from "../reports/aggregate";
import { accounting, byState, sellableRows, whereItIs } from "./views";

const ORIGINAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

const STYLES = styles as unknown as Style[];
const SKUS = STYLES.flatMap(skusOf);
const SKU = SKUS[0]!.id;
const W = "loc-w";
const AT = "2026-12-01T06:00:00.000Z";
const AS_OF = "2026-12-11";
const mv = (skuId: string, qty: number, kind: Movement["kind"] = "receipt", id = `${skuId}-${kind}`): Movement => ({
  id,
  at: AT,
  skuId,
  locationId: W,
  state: "ready",
  ownerId: "co-in",
  qty,
  kind,
  refType: "receipt",
  refId: "rcp-1",
  by: "x",
  createdAt: AT,
  updatedAt: AT,
});
const garment = mv(SKU, 5);
const fabric = mv("mat-fab-jersey", 120.5);
const used = mv("mat-fab-jersey", -20.5, "consumption");
const LEDGER = [garment, fabric, used];
const ROWS = balances(LEDGER);

describe("edge: the material ids that reach the ledger", () => {
  it("every seeded fabric, trim and packaging material has a `mat-` id, so the views can tell it from a garment SKU", () => {
    const nonGarment = (materials as unknown as Material[]).filter((m) => m.kind !== "garment");
    expect(nonGarment.length).toBeGreaterThan(0);
    expect(nonGarment.filter((m) => !m.id.startsWith("mat-")).map((m) => m.id)).toEqual([]);
  });

  it("no garment SKU id starts with `mat-`", () => {
    expect(SKUS.filter((s) => s.id.startsWith("mat-"))).toEqual([]);
  });
});

describe("edge: overview views ignore material rows", () => {
  it("where-it-is lists only garment SKUs", () => {
    expect(whereItIs(ROWS, SKUS, {}).map((r) => r.skuId)).toEqual([SKU]);
    expect(whereItIs(ROWS, SKUS, { locationId: W, state: "ready" }).map((r) => r.skuId)).toEqual([SKU]);
  });

  it("the per-state piece counts do not add metres of fabric", () => {
    expect(byState(ROWS, W).ready).toBe(5);
    expect(byState(ROWS).ready).toBe(5);
  });

  it("the accounting totals count garment pieces only", () => {
    const a = accounting(ROWS, SKUS, STYLES);
    expect(a.total.qty).toBe(5);
    expect(a.byLocation.get(W)?.qty).toBe(5);
    expect(a.byOwner.get("co-in")?.qty).toBe(5);
  });

  it("ready-to-sell lists garment SKUs only", () => {
    expect(sellableRows(ROWS, SKUS, [W]).map((r) => r.sku.id)).toEqual([SKU]);
  });
});

describe("edge: stock reports ignore material rows", () => {
  it("on hand as of a date shows garment SKUs only", () => {
    expect(onHandRows(LEDGER, AS_OF).map((r) => r.skuId)).toEqual([SKU]);
  });

  it("ageing shows garment SKUs only", () => {
    expect(ageingRows(LEDGER, AS_OF).map((r) => r.skuId)).toEqual([SKU]);
  });

  it("valuation pieces count garments only", () => {
    expect(valuationRows(LEDGER, STYLES, AS_OF).map((r) => [r.locationId, r.qty])).toEqual([[W, 5]]);
  });

  it("stock-outs never report a material", () => {
    const out = stockOuts([...LEDGER, mv("mat-zip", 3), mv("mat-zip", -3, "consumption", "z2")], [W], SKUS.map((s) => s.id));
    expect(out.some((o) => o.skuId.startsWith("mat-"))).toBe(false);
  });
});
