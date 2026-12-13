// S5.10: the material opening balances and issues in the seeded ledger must not change any garment total.
import { balances, onHand, type Movement } from "@enzi/domain/stock/ledger";
import { skusOf, type Style } from "@enzi/domain/product/style";
import { describe, expect, it } from "vitest";
import orderSeed from "@/src/data/seed/selling/order-movements.json";
import shippedSeed from "@/src/data/seed/selling/shipped-movements.json";
import posSeed from "@/src/data/seed/selling/pos-movements.json";
import returnSeed from "@/src/data/seed/selling/return-movements.json";
import openingSeed from "@/src/data/seed/stock/movements.json";
import historySeed from "@/src/data/seed/stock/sales-history-movements.json";
import receiptSeed from "@/src/data/seed/stock/receipt-movements.json";
import transferSeed from "@/src/data/seed/stock/transfer-movements.json";
import materialSeed from "@/src/data/seed/stock/material-movements.json";
import putawaySeed from "@/src/data/seed/warehouse/putaway-movements.json";
import styles from "@/src/data/seed/stock/styles.json";
import purchaseOrders from "@/src/data/seed/buying/purchase-orders.json";
import { ageingRows, onHandRows, stockOuts, valuationRows } from "../reports/aggregate";
import { accounting, byState, sellableRows, whereItIs } from "../overview/views";

const stamp = { createdAt: "2026-12-10T00:00:00.000Z", updatedAt: "2026-12-10T00:00:00.000Z" };
const wrap = (rows: unknown[]) => (rows as Omit<Movement, "createdAt" | "updatedAt">[]).map((r) => ({ ...r, ...stamp }) as Movement);
const garment = wrap([...openingSeed, ...transferSeed, ...receiptSeed, ...orderSeed, ...shippedSeed, ...posSeed, ...returnSeed, ...putawaySeed, ...historySeed]);
const materials = wrap(materialSeed);
const withMaterials = [...garment, ...materials];

const STYLES = styles as unknown as Style[];
const SKUS = STYLES.flatMap(skusOf);
const PLACES = ["loc-bhiwandi", "loc-store-bandra", "loc-store-khan", "loc-store-indira", "loc-store-jubilee"];
const AS_OF = "2026-12-13";

describe("material seed", () => {
  it("is all material rows", () => {
    expect(materials.length).toBeGreaterThan(0);
    expect(materials.every((m) => m.skuId.startsWith("mat-"))).toBe(true);
  });

  it("leaves every garment total unchanged", () => {
    expect(onHandRows(withMaterials, AS_OF)).toEqual(onHandRows(garment, AS_OF));
    expect(ageingRows(withMaterials, AS_OF)).toEqual(ageingRows(garment, AS_OF));
    expect(valuationRows(withMaterials, STYLES, AS_OF)).toEqual(valuationRows(garment, STYLES, AS_OF));
    const ids = SKUS.map((s) => s.id);
    expect(stockOuts(withMaterials, PLACES, ids)).toEqual(stockOuts(garment, PLACES, ids));
    const a = balances(withMaterials);
    const b = balances(garment);
    expect(accounting(a, SKUS, STYLES)).toEqual(accounting(b, SKUS, STYLES));
    expect(byState(a)).toEqual(byState(b));
    expect(sellableRows(a, SKUS, PLACES)).toEqual(sellableRows(b, SKUS, PLACES));
    expect(whereItIs(a, SKUS, {})).toEqual(whereItIs(b, SKUS, {}));
  });

  it("puts at the factory exactly what the work orders record as issued", () => {
    const issued = new Map<string, number>();
    for (const po of purchaseOrders as { supplierId: string; issues?: { lines: { materialId: string; qty: number }[] }[] }[]) {
      if (po.supplierId !== "sup-kavya") continue;
      for (const i of po.issues ?? []) for (const l of i.lines) issued.set(l.materialId, (issued.get(l.materialId) ?? 0) + l.qty);
    }
    expect(issued.size).toBeGreaterThan(0);
    for (const [materialId, qty] of issued) expect(onHand(materials, { skuId: materialId, locationId: "loc-kavya", state: "ready" })).toBe(qty);
  });

  it("never leaves a negative balance", () => {
    expect(balances(materials).some((r) => r.negative)).toBe(false);
  });
});
