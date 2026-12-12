// S-G.4b edge cases: the late-po item's detail carries the recorded late reason; the owner is unchanged.
import type { PurchaseOrder } from "@enzi/domain/procurement/purchase-order";
import { describe, expect, it } from "vitest";
import { buildAttention, type AttentionData, type Person } from "./engine";

const TODAY = "2026-12-10";
const founder: Person = { id: "u-f", name: "Sujith", role: "founder" };
const aditi: Person = { id: "u-a", name: "Aditi", role: "sourcing" };
const users = [founder, aditi];

const po = (over: Partial<PurchaseOrder> = {}): PurchaseOrder =>
  ({
    id: "po1",
    createdAt: "t",
    updatedAt: "t",
    number: "PO-IN-000001",
    status: "confirmed",
    companyId: "co-in",
    supplierId: "s1",
    deliverToId: "l1",
    currency: "INR",
    fxRate: 1,
    paymentTerms: "",
    purpose: "Pace Tee",
    ownerId: aditi.id,
    orderDate: "2026-11-01",
    lines: [{ id: "l1", materialId: "m1", qty: 1200, uom: "m", rate: 312, taxPct: 5, tolerancePct: 5, dueDate: "2026-12-07", receivedQty: 0, invoicedQty: 0 }],
    charges: { freight: 0, insurance: 0, duty: 0, other: 0 },
    notes: "",
    history: [],
    ...over,
  }) as PurchaseOrder;

const data = (pos: PurchaseOrder[]): AttentionData => ({
  pos,
  rfqs: [],
  samples: [],
  requisitions: [],
  contractItems: [],
  users,
  supplierName: () => "Shree Textiles",
  materialName: () => "Core jersey",
});

const lateItem = (p: PurchaseOrder, user: Person = aditi) => buildAttention(data([p]), user, TODAY).find((i) => i.kind === "late-po")!;
const at = "2026-12-09T09:00:00Z";

describe("late-po detail", () => {
  it("no reason: '<purpose> · No reason recorded'", () => {
    expect(lateItem(po()).detail).toBe("Pace Tee · No reason recorded");
  });

  it("reason with a note: '<purpose> · Late: <label> (<note>)'", () => {
    expect(lateItem(po({ late: { reason: "transport", note: "Port strike", at, by: "Aditi" } })).detail).toBe("Pace Tee · Late: Transport (Port strike)");
  });

  it("reason without a note has no brackets", () => {
    expect(lateItem(po({ late: { reason: "material-delay", at, by: "Aditi" } })).detail).toBe("Pace Tee · Late: Material delay");
  });

  it("an empty note string is treated as no note", () => {
    expect(lateItem(po({ late: { reason: "quality-rework", note: "", at, by: "Aditi" } })).detail).toBe("Pace Tee · Late: Quality rework");
  });

  it("every reason label renders without undefined/NaN", () => {
    for (const reason of ["supplier-capacity", "material-delay", "quality-rework", "transport", "other"] as const) {
      const d = lateItem(po({ late: { reason, note: "x", at, by: "A" } })).detail ?? "";
      expect(d).toMatch(/^Pace Tee · Late: \S/);
      expect(d).not.toMatch(/undefined|NaN/);
    }
  });

  it("an empty purpose leaves no leading separator", () => {
    expect(lateItem(po({ purpose: "" })).detail).toBe("No reason recorded");
    expect(lateItem(po({ purpose: "", late: { reason: "transport", at, by: "A" } })).detail).toBe("Late: Transport");
  });

  it("the owner is unchanged by a reason (still the PO owner / sourcing lead)", () => {
    const a = lateItem(po());
    const b = lateItem(po({ late: { reason: "transport", note: "Port strike", at, by: "Aditi" } }));
    expect(b.ownerId).toBe(a.ownerId);
    expect(b.ownerId).toBe(aditi.id);
    const noOwner = lateItem(po({ ownerId: undefined as never, late: { reason: "transport", at, by: "A" } }), founder);
    expect(noOwner.ownerId).toBe(aditi.id);
  });

  it("a PO that is no longer late gives no late-po item even with a stored reason", () => {
    const done = po({ status: "received", late: { reason: "transport", at, by: "A" }, lines: [{ ...po().lines[0], receivedQty: 1200 }] });
    expect(buildAttention(data([done]), aditi, TODAY).find((i) => i.kind === "late-po")).toBeUndefined();
  });
});
