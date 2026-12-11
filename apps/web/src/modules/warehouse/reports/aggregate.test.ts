import { describe, expect, it } from "vitest";
import { arrivalsRegister, binOccupancy, manifestsByCourier, picksRegister, putawayBacklog } from "./aggregate";

const mv = (o: Record<string, unknown>) => ({ id: "m", ownerId: "co-in", kind: "receipt", state: "ready", by: "t", createdAt: "", updatedAt: "", locationId: "loc-w", ...o }) as never;

describe("binOccupancy", () => {
  it("lists every bin with pieces, max, style-colours and rule breaks", () => {
    const rows = binOccupancy(
      [{ code: "A-01", zone: "S", maxPieces: 5 }, { code: "A-02", zone: "S", oneStyleColour: true }, { code: "A-03", zone: "S" }],
      [{ code: "S", name: "Storage", kind: "storage" }],
      [mv({ at: "2026-12-01T00:00:00Z", skuId: "sku-a-red-m", binId: "A-01", qty: 7 }), mv({ at: "2026-12-01T00:00:00Z", skuId: "sku-a-red-m", binId: "A-02", qty: 1 }), mv({ at: "2026-12-01T00:00:00Z", skuId: "sku-a-blue-m", binId: "A-02", qty: 2 })],
      "loc-w",
    );
    expect(rows).toEqual([
      { bin: "A-01", zone: "Storage", pieces: 7, max: 5, styleColours: 1, flags: "Over the limit by 2" },
      { bin: "A-02", zone: "Storage", pieces: 3, max: "", styleColours: 2, flags: "Holds more than one style and colour" },
      { bin: "A-03", zone: "Storage", pieces: 0, max: "", styleColours: 0, flags: "" },
    ]);
  });
});

describe("picksRegister", () => {
  const short = (o: object) => ({ id: "p", by: "t", locationId: "loc-w", createdAt: "", updatedAt: "", skuId: "sku-a-red-m", qty: 2, reason: "Not in bin", ...o }) as never;
  it("shows shorts in range with the picked pieces of that item on the batch or shipment", () => {
    const rows = picksRegister(
      [short({ at: "2026-12-05T10:00:00.000Z", refType: "transfer-batch", refId: "b1" }), short({ at: "2026-12-06T10:00:00.000Z", refType: "shipment", refId: "s1", qty: 1 }), short({ at: "2026-11-01T10:00:00.000Z", refType: "shipment", refId: "s1" })],
      [{ id: "b1", number: "TB-000001", transferIds: ["t1"] }],
      [{ id: "t1", lines: [{ skuId: "sku-a-red-m", qty: 10, pickedQty: 8 }] }] as never,
      [{ id: "s1", number: "SHP-000001", lines: [{ skuId: "sku-a-red-m", qty: 3 }] }] as never,
      "2026-12-01",
      "2026-12-31",
    );
    expect(rows).toEqual([
      { date: "2026-12-06", ref: "SHP-000001", skuId: "sku-a-red-m", picked: 3, short: 1, reason: "Not in bin" },
      { date: "2026-12-05", ref: "TB-000001", skuId: "sku-a-red-m", picked: 8, short: 2, reason: "Not in bin" },
    ]);
  });
});

describe("manifestsByCourier", () => {
  it("lists closed manifests closed in range, by courier, with shipment and piece counts", () => {
    const m = (o: object) => ({ id: "m", number: "MAN-000001", courier: "DTDC", shipmentIds: ["a", "b"], status: "closed", closedAt: "2026-12-05T10:00:00.000Z", ...o }) as never;
    const rows = manifestsByCourier(
      [m({}), m({ id: "n", number: "MAN-000002", courier: "Blue Dart", shipmentIds: ["a"] }), m({ id: "o", status: "open", closedAt: undefined }), m({ id: "p", closedAt: "2026-10-01T00:00:00.000Z" })],
      [{ id: "a", lines: [{ skuId: "x", qty: 2 }] }, { id: "b", lines: [{ skuId: "x", qty: 3 }] }] as never,
      "2026-12-01",
      "2026-12-31",
    );
    expect(rows).toEqual([
      { date: "2026-12-05", courier: "Blue Dart", number: "MAN-000002", shipments: 1, pieces: 2 },
      { date: "2026-12-05", courier: "DTDC", number: "MAN-000001", shipments: 2, pieces: 5 },
    ]);
  });
});

describe("arrivalsRegister", () => {
  const docs = { commercialInvoice: true, packingList: false, transportDocument: true, certificateOfOrigin: true, billOfEntry: true, insurance: true, inspectionCertificate: true };
  const a = (o: object) => ({ id: "a1", number: "ARR-0001", poId: "po1", arrivedAt: "2026-12-05T08:00:00.000Z", carrier: "VRL", lrAwbNo: "LR1", documents: docs, ...o }) as never;
  it("shows number, date, PO, carrier, AWB, received and missing documents", () => {
    const rows = arrivalsRegister([a({}), a({ id: "a2", number: "ARR-0002", arrivedAt: "2026-01-01T08:00:00.000Z" })], [{ arrivalId: "a1", status: "posted" }], () => "PO-1", "2026-12-01", "2026-12-31");
    expect(rows).toEqual([{ number: "ARR-0001", date: "2026-12-05", po: "PO-1", carrier: "VRL", awb: "LR1", received: "Yes", missing: "Packing list" }]);
  });
});

describe("putawayBacklog", () => {
  it("ages the oldest unbinned pieces still waiting, first in first out", () => {
    const rows = putawayBacklog(
      [
        mv({ at: "2026-12-01T09:00:00Z", skuId: "sku-a-red-m", qty: 4 }),
        mv({ at: "2026-12-05T09:00:00Z", skuId: "sku-a-red-m", qty: 6 }),
        mv({ at: "2026-12-06T09:00:00Z", skuId: "sku-a-red-m", qty: -4 }), // putaway of the oldest 4
        mv({ at: "2026-12-06T09:00:00Z", skuId: "sku-a-red-m", binId: "A-01", qty: 4 }),
      ],
      "loc-w",
      "2026-12-10",
    );
    expect(rows).toEqual([{ skuId: "sku-a-red-m", state: "ready", pieces: 6, ageDays: 5 }]);
  });
  it("is empty when nothing waits", () => {
    expect(putawayBacklog([], "loc-w", "2026-12-10")).toEqual([]);
  });
});
