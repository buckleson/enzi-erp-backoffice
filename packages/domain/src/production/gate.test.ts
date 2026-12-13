import { describe, expect, it } from "vitest";
import { receiptGate } from "./gate";

const po = { id: "p1", kind: "job-work" as const, lines: [{ id: "l1", materialId: "g" }, { id: "l2", materialId: "t" }] } as never;
const orders = [{ id: "o1", number: "PRD-000001", poId: "p1", poLineId: "l1" }];
const fin = (status: "passed" | "failed" | "planned", lotSize = 100) => [{ id: "i1", kind: "final" as const, productionOrderId: "o1", status, lotSize }] as never;
const base = { po, productionOrders: orders, receipts: [], garmentIds: new Set(["g"]) };

describe("receiptGate", () => {
  it("refuses a line with no production order", () => {
    expect(receiptGate({ ...base, productionOrders: [], inspections: [], lines: [{ poLineId: "l1", qty: 1 }] })).toBe("This line has no production order yet.");
  });
  it("refuses without a passed final", () => {
    expect(receiptGate({ ...base, inspections: fin("failed"), lines: [{ poLineId: "l1", qty: 1 }] })).toBe("Final inspection has not passed for PRD-000001.");
  });
  it("allows up to the passed lot and refuses above it, counting posted receipts", () => {
    const lines = [{ poLineId: "l1", qty: 60 }];
    expect(receiptGate({ ...base, inspections: fin("passed"), lines })).toBeNull();
    const receipts = [{ poId: "p1", status: "posted" as const, lines: [{ poLineId: "l1", qty: 50 }] }] as never;
    expect(receiptGate({ ...base, receipts, inspections: fin("passed"), lines })).toContain("Only 50");
  });
  it("leaves goods orders and non-garment lines alone", () => {
    expect(receiptGate({ ...base, po: { ...(po as object), kind: undefined } as never, inspections: [], lines: [{ poLineId: "l1", qty: 1 }] })).toBeNull();
    expect(receiptGate({ ...base, inspections: [], lines: [{ poLineId: "l2", qty: 1 }] })).toBeNull();
  });
});
