import { isJobWork, type PurchaseOrder } from "../procurement/purchase-order";
import type { Receipt } from "../procurement/receipt";
import { finalPassedQty, type Inspection } from "./inspection";
import type { ProductionOrder } from "./order";

/**
 * Nothing a factory makes enters stock without a passed final inspection. For a job-work order's garment lines: refuses a
 * line with no production order or none passed, and a quantity above what passed minus what was already received.
 * Returns the reason, or null when the receipt may go ahead. Goods orders and non-garment lines are not checked.
 */
export function receiptGate(args: {
  po: Pick<PurchaseOrder, "id" | "kind" | "lines">;
  lines: readonly { poLineId: string; qty: number }[];
  productionOrders: readonly Pick<ProductionOrder, "id" | "number" | "poId" | "poLineId">[];
  inspections: readonly Pick<Inspection, "id" | "kind" | "productionOrderId" | "previousId" | "status" | "lotSize">[];
  receipts: readonly Pick<Receipt, "poId" | "status" | "lines">[];
  /** Material ids that are garments; when given, other lines are not checked. */
  garmentIds?: ReadonlySet<string>;
}): string | null {
  const { po, lines, productionOrders, inspections, receipts, garmentIds } = args;
  if (!isJobWork(po)) return null;
  const poLines = new Set(po.lines.filter((l) => !garmentIds || garmentIds.has(l.materialId)).map((l) => l.id));
  for (const poLineId of new Set(lines.filter((l) => l.qty > 0).map((l) => l.poLineId))) {
    if (!poLines.has(poLineId)) continue;
    const orders = productionOrders.filter((o) => o.poId === po.id && o.poLineId === poLineId);
    if (orders.length === 0) return "This line has no production order yet.";
    const passed = orders.map((o) => ({ o, qty: finalPassedQty(o.id, inspections) }));
    const unpassed = passed.find((p) => p.qty === 0);
    if (passed.every((p) => p.qty === 0)) return `Final inspection has not passed for ${unpassed!.o.number}.`;
    const allowed =
      passed.reduce((s, p) => s + p.qty, 0) -
      receipts
        .filter((r) => r.poId === po.id && r.status === "posted")
        .flatMap((r) => r.lines)
        .filter((l) => l.poLineId === poLineId)
        .reduce((s, l) => s + l.qty, 0);
    const asked = lines.filter((l) => l.poLineId === poLineId).reduce((s, l) => s + l.qty, 0);
    if (asked > Math.max(0, allowed)) return `Only ${Math.max(0, allowed)} pieces have passed final inspection and are still to receive on this line.`;
  }
  return null;
}
