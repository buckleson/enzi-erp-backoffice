import { describe, expect, it } from "vitest";
import { buildTasks, type TaskData } from "./build";

const mv = (o: Record<string, unknown>) => ({ id: "m", at: "2026-12-01T00:00:00.000Z", ownerId: "co-in", kind: "receipt", by: "t", createdAt: "", updatedAt: "", ...o }) as never;
const empty: TaskData = { warehouseId: "loc-w", arrivals: [], receipts: [], ledger: [], transfers: [], batches: [], shipments: [], manifests: [], returns: [], counts: [] };
const full: TaskData = {
  warehouseId: "loc-w",
  arrivals: [{ id: "a1", number: "ARR-0001" }, { id: "a2", number: "ARR-0002" }],
  receipts: [{ arrivalId: "a2", status: "posted" }],
  ledger: [
    mv({ skuId: "sku-a-b-m", locationId: "loc-w", state: "awaiting-inspection", qty: 7 }),
    mv({ skuId: "sku-a-b-s", locationId: "loc-w", state: "ready", qty: 5 }), // no bin: waits for putaway
  ],
  transfers: [{ id: "t1", number: "TR-000001", status: "dispatched", toLocationId: "loc-store-bandra" }, { id: "t2", number: "TR-000002", status: "dispatched", toLocationId: "loc-store-other" }],
  batches: [
    { id: "b1", number: "TB-000001", status: "open", dispatchDay: "Tue", transferIds: ["t1", "t2"] },
    { id: "b2", number: "TB-000002", status: "picked", dispatchDay: "Fri", transferIds: ["t3"] },
    { id: "b3", number: "TB-000003", status: "dispatched", dispatchDay: "Fri", transferIds: ["t4"] },
  ],
  shipments: [{ id: "s1", status: "pick" }, { id: "s2", status: "picked" }, { id: "s3", status: "packed" }, { id: "s4", status: "packed" }],
  manifests: [{ id: "m1", status: "open", shipmentIds: ["s4"] }, { id: "m2", status: "closed", shipmentIds: ["s3"] }],
  returns: [{ id: "r1", status: "received", locationId: "loc-w" }, { id: "r2", status: "inspected", locationId: "loc-w" }],
  counts: [{ id: "c1", status: "counting", locationId: "loc-w", dueDate: "2026-12-20" }, { id: "c2", status: "planned", locationId: "loc-w", dueDate: "2026-12-21" }],
};
const summary = (d: TaskData, role: string, locationId?: string) => buildTasks(d, { role: role as never, locationId }).map((t) => [t.id, t.count]);

describe("buildTasks", () => {
  it("says nothing for no documents", () => {
    expect(summary(empty, "founder")).toEqual([]);
  });
  it("derives every source for the founder", () => {
    const tasks = buildTasks(full, { role: "founder" });
    expect(tasks.map((t) => [t.id, t.count])).toEqual([
      ["arrivals", 1],
      ["qc", 7],
      ["putaway", 5],
      ["receive", 2],
      ["batch-pick-b1", 2],
      ["online-pick", 1],
      ["online-pack", 1],
      ["batch-dispatch-b2", 1],
      ["unmanifested", 1],
      ["manifests", 1],
      ["returns", 1],
      ["counts", 1],
    ]);
    expect(tasks.find((t) => t.id === "batch-pick-b1")).toMatchObject({ due: "Dispatch Tue", href: "/warehouse/transfer-batches/view?id=b1" });
    expect(tasks.find((t) => t.id === "counts")?.due).toBe("Due 2026-12-20");
  });
  it("filters by the user's actions", () => {
    expect(summary(full, "qc").map(([id]) => id)).toEqual(["qc"]);
    expect(summary(full, "auditor")).toEqual([]);
    const warehouse = summary(full, "warehouse").map(([id]) => id);
    expect(warehouse).toContain("online-pick");
    expect(warehouse).not.toContain("qc");
  });
  it("keeps a store to its own place", () => {
    const own = buildTasks(full, { role: "store", locationId: "loc-store-bandra" }).map((t) => [t.id, t.count]);
    expect(own).toEqual([["receive", 1]]);
    expect(summary(full, "store", "loc-store-nowhere")).toEqual([]);
  });
});
