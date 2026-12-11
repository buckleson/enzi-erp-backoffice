import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { daysBetween } from "@/src/modules/selling/reports/aggregate";
import { arrivalsRegister, binOccupancy, manifestsByCourier, picksRegister, putawayBacklog } from "./aggregate";

// Local days are Indian calendar days. Pin the zone so 00:30 IST is the same day on every machine.
const ORIGINAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

const deepFreeze = <T>(o: T): T => {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
};
const mv = (o: Record<string, unknown>) => ({ id: "m", ownerId: "co-in", kind: "receipt", state: "ready", by: "t", createdAt: "", updatedAt: "", locationId: "loc-w", at: "2026-12-01T09:00:00Z", skuId: "sku-a-red-m", ...o }) as never;
const noText = (rows: unknown) => expect(JSON.stringify(rows)).not.toMatch(/undefined|NaN|null/);

describe("daysBetween (now exported)", () => {
  it("counts whole calendar days across a month and a year end, and back", () => {
    expect(daysBetween("2026-11-30", "2026-12-01")).toBe(1);
    expect(daysBetween("2026-12-31", "2027-01-02")).toBe(2);
    expect(daysBetween("2026-12-10", "2026-12-10")).toBe(0);
    expect(daysBetween("2026-12-10", "2026-12-08")).toBe(-2);
  });
});

describe("binOccupancy edges", () => {
  const zones = [{ code: "S", name: "Storage", kind: "storage" }] as never;
  it("flags nothing at exactly the max and one piece over at max+1", () => {
    const rows = binOccupancy(
      [{ code: "A-01", zone: "S", maxPieces: 5 }, { code: "A-02", zone: "S", maxPieces: 5 }],
      zones,
      [mv({ binId: "A-01", qty: 5 }), mv({ binId: "A-02", qty: 6 })],
      "loc-w",
    );
    expect(rows.map((r) => [r.bin, r.pieces, r.flags])).toEqual([
      ["A-01", 5, ""],
      ["A-02", 6, "Over the limit by 1"],
    ]);
  });
  it("one-style bin: two sizes of one style-colour is fine, a second colour breaks it; both breaks join with '; '", () => {
    const rows = binOccupancy(
      [{ code: "A-01", zone: "S", oneStyleColour: true }, { code: "A-02", zone: "S", oneStyleColour: true, maxPieces: 2 }],
      zones,
      [mv({ binId: "A-01", qty: 1, skuId: "sku-a-red-m" }), mv({ binId: "A-01", qty: 1, skuId: "sku-a-red-l" }), mv({ binId: "A-02", qty: 2, skuId: "sku-a-red-m" }), mv({ binId: "A-02", qty: 1, skuId: "sku-a-blue-m" })],
      "loc-w",
    );
    expect(rows[0]).toMatchObject({ bin: "A-01", styleColours: 1, flags: "" });
    expect(rows[1]).toMatchObject({ bin: "A-02", pieces: 3, styleColours: 2, flags: "Over the limit by 1; Holds more than one style and colour" });
  });
  it("a mixed bin without the one-style rule is not flagged", () => {
    const rows = binOccupancy([{ code: "A-01", zone: "S" }], zones, [mv({ binId: "A-01", qty: 1, skuId: "sku-a-red-m" }), mv({ binId: "A-01", qty: 1, skuId: "sku-b-blue-m" })], "loc-w");
    expect(rows[0]).toMatchObject({ styleColours: 2, flags: "" });
  });
  it("ignores stock in a same-named bin at another place", () => {
    const rows = binOccupancy([{ code: "A-01", zone: "S", maxPieces: 1 }], zones, [mv({ binId: "A-01", qty: 9, locationId: "loc-other" }), mv({ binId: "A-01", qty: 1 })], "loc-w");
    expect(rows).toEqual([{ bin: "A-01", zone: "Storage", pieces: 1, max: 1, styleColours: 1, flags: "" }]);
  });
  it("an emptied bin reads 0 and an unknown zone shows its code; no undefined or NaN", () => {
    const rows = binOccupancy([{ code: "A-01", zone: "Z9", maxPieces: 3 }], zones, [mv({ binId: "A-01", qty: 2 }), mv({ binId: "A-01", qty: -2 })], "loc-w");
    expect(rows).toEqual([{ bin: "A-01", zone: "Z9", pieces: 0, max: 3, styleColours: 0, flags: "" }]);
    noText(rows);
  });
  it("no bins gives no rows", () => {
    expect(binOccupancy([], zones, [mv({ binId: "A-01", qty: 2 })], "loc-w")).toEqual([]);
  });
  it("does not mutate its inputs", () => {
    const bins = deepFreeze([{ code: "A-01", zone: "S", maxPieces: 1 }]);
    const ledger = deepFreeze([mv({ binId: "A-01", qty: 3 })]);
    const before = JSON.stringify([bins, ledger]);
    expect(() => binOccupancy(bins, deepFreeze(zones), ledger, "loc-w")).not.toThrow();
    expect(JSON.stringify([bins, ledger])).toBe(before);
  });
});

describe("picksRegister edges", () => {
  const short = (o: object) => ({ id: "p", by: "t", locationId: "loc-w", createdAt: "", updatedAt: "", skuId: "sku-a-red-m", qty: 1, reason: "Not in bin", refType: "shipment", refId: "s1", at: "2026-12-05T10:00:00.000Z", ...o }) as never;
  it("a short with no matching batch or shipment keeps its raw ref and 0 picked", () => {
    const rows = picksRegister([short({ refType: "transfer-batch", refId: "gone-b", at: "2026-12-05T10:00:00.000Z" }), short({ refId: "gone-s", at: "2026-12-04T10:00:00.000Z" })], [], [], [], "", "");
    expect(rows).toEqual([
      { date: "2026-12-05", ref: "gone-b", skuId: "sku-a-red-m", picked: 0, short: 1, reason: "Not in bin" },
      { date: "2026-12-04", ref: "gone-s", skuId: "sku-a-red-m", picked: 0, short: 1, reason: "Not in bin" },
    ]);
  });
  it("several shorts on one batch each get a row; picked sums only that SKU across the batch's transfers; missing pickedQty counts 0", () => {
    const rows = picksRegister(
      [short({ refType: "transfer-batch", refId: "b1", at: "2026-12-05T10:00:00.000Z", qty: 2 }), short({ refType: "transfer-batch", refId: "b1", at: "2026-12-05T11:00:00.000Z", skuId: "sku-a-blue-m", qty: 3 })],
      [{ id: "b1", number: "TB-000001", transferIds: ["t1", "t2"] }],
      [
        { id: "t1", lines: [{ skuId: "sku-a-red-m", qty: 5, pickedQty: 4 }, { skuId: "sku-a-blue-m", qty: 5 }] },
        { id: "t2", lines: [{ skuId: "sku-a-red-m", qty: 5, pickedQty: 3 }] },
        { id: "t9", lines: [{ skuId: "sku-a-red-m", qty: 9, pickedQty: 9 }] },
      ] as never,
      [],
      "2026-12-01",
      "2026-12-31",
    );
    expect(rows).toEqual([
      { date: "2026-12-05", ref: "TB-000001", skuId: "sku-a-blue-m", picked: 0, short: 3, reason: "Not in bin" },
      { date: "2026-12-05", ref: "TB-000001", skuId: "sku-a-red-m", picked: 7, short: 2, reason: "Not in bin" },
    ]);
    noText(rows);
  });
  it("the range is local-inclusive: 00:30 IST on the first day and 23:59 IST on the last are in, 00:00 IST the next day is out", () => {
    const rows = picksRegister(
      [
        short({ id: "a", at: "2026-11-30T19:00:00.000Z" }), // 1 Dec 00:30 IST
        short({ id: "b", at: "2026-11-30T18:29:00.000Z" }), // 30 Nov 23:59 IST
        short({ id: "c", at: "2026-12-31T18:29:00.000Z" }), // 31 Dec 23:59 IST
        short({ id: "d", at: "2026-12-31T18:30:00.000Z" }), // 1 Jan 00:00 IST
      ],
      [],
      [],
      [],
      "2026-12-01",
      "2026-12-31",
    );
    expect(rows.map((r) => r.date)).toEqual(["2026-12-31", "2026-12-01"]);
  });
  it("a single-day range keeps that whole local day only", () => {
    const rows = picksRegister(
      [short({ at: "2026-12-04T18:30:00.000Z" }), short({ at: "2026-12-05T18:29:59.000Z" }), short({ at: "2026-12-05T18:30:00.000Z" })],
      [],
      [],
      [],
      "2026-12-05",
      "2026-12-05",
    );
    expect(rows.map((r) => r.date)).toEqual(["2026-12-05", "2026-12-05"]);
  });
  it("does not mutate its inputs", () => {
    const shorts = deepFreeze([short({ at: "2026-12-01T10:00:00.000Z" }), short({ at: "2026-12-05T10:00:00.000Z" })]);
    const ships = deepFreeze([{ id: "s1", number: "SHP-1", lines: [{ skuId: "sku-a-red-m", qty: 2 }] }]) as never;
    const before = JSON.stringify(shorts);
    expect(() => picksRegister(shorts, [], [], ships, "", "")).not.toThrow();
    expect(JSON.stringify(shorts)).toBe(before);
  });
});

describe("manifestsByCourier edges", () => {
  const m = (o: object) => ({ id: "m", number: "MAN-000001", courier: "DTDC", shipmentIds: ["a"], status: "closed", closedAt: "2026-12-05T10:00:00.000Z", ...o }) as never;
  const ships = [{ id: "a", lines: [{ skuId: "x", qty: 2 }, { skuId: "y", qty: 1 }] }, { id: "b", lines: [{ skuId: "x", qty: 4 }] }] as never;
  it("an open manifest is left out (recorded: only closed manifests show)", () => {
    expect(manifestsByCourier([m({ status: "open", closedAt: undefined })], ships, "", "")).toEqual([]);
  });
  it("groups by courier, then date, then number; pieces are whole sums of every line", () => {
    const rows = manifestsByCourier(
      [
        m({ id: "1", number: "MAN-000003", courier: "DTDC", closedAt: "2026-12-06T10:00:00.000Z", shipmentIds: ["a", "b"] }),
        m({ id: "2", number: "MAN-000002", courier: "Blue Dart", closedAt: "2026-12-07T10:00:00.000Z", shipmentIds: ["b"] }),
        m({ id: "3", number: "MAN-000001", courier: "DTDC", closedAt: "2026-12-05T10:00:00.000Z", shipmentIds: ["a"] }),
        m({ id: "4", number: "MAN-000004", courier: "Delhivery", closedAt: "2026-12-05T10:00:00.000Z", shipmentIds: [] }),
      ],
      ships,
      "2026-12-01",
      "2026-12-31",
    );
    expect(rows).toEqual([
      { date: "2026-12-07", courier: "Blue Dart", number: "MAN-000002", shipments: 1, pieces: 4 },
      { date: "2026-12-05", courier: "Delhivery", number: "MAN-000004", shipments: 0, pieces: 0 },
      { date: "2026-12-05", courier: "DTDC", number: "MAN-000001", shipments: 1, pieces: 3 },
      { date: "2026-12-06", courier: "DTDC", number: "MAN-000003", shipments: 2, pieces: 7 },
    ]);
    for (const r of rows) expect(Number.isInteger(r.pieces)).toBe(true);
  });
  it("uses the local close day for the range: closed 00:30 IST on the first day is in, 23:59 IST the day before is out", () => {
    const rows = manifestsByCourier([m({ id: "1", closedAt: "2026-11-30T19:00:00.000Z" }), m({ id: "2", closedAt: "2026-11-30T18:29:00.000Z" })], ships, "2026-12-01", "2026-12-01");
    expect(rows).toEqual([{ date: "2026-12-01", courier: "DTDC", number: "MAN-000001", shipments: 1, pieces: 3 }]);
  });
  it("a shipment not found counts in shipments but adds no pieces", () => {
    expect(manifestsByCourier([m({ shipmentIds: ["a", "gone"] })], ships, "", "")[0]).toMatchObject({ shipments: 2, pieces: 3 });
  });
  it("does not mutate its inputs", () => {
    const ms = deepFreeze([m({ id: "1", courier: "DTDC" }), m({ id: "2", courier: "Blue Dart" })]);
    const before = JSON.stringify(ms);
    expect(() => manifestsByCourier(ms, deepFreeze(ships), "", "")).not.toThrow();
    expect(JSON.stringify(ms)).toBe(before);
  });
});

describe("arrivalsRegister edges", () => {
  const all = { commercialInvoice: true, packingList: true, transportDocument: true, certificateOfOrigin: true, billOfEntry: true, insurance: true, inspectionCertificate: true };
  const a = (o: object) => ({ id: "a1", number: "ARR-0001", poId: "po1", arrivedAt: "2026-12-05T08:00:00.000Z", carrier: "VRL", lrAwbNo: "LR1", documents: all, ...o }) as never;
  it("all documents present gives an empty missing column; several missing join with '; ' in list order", () => {
    const rows = arrivalsRegister(
      [a({}), a({ id: "a2", number: "ARR-0002", arrivedAt: "2026-12-06T08:00:00.000Z", documents: { ...all, insurance: false, commercialInvoice: false } })],
      [],
      (id) => id,
      "",
      "",
    );
    expect(rows.map((r) => r.missing)).toEqual(["", "Commercial invoice; Insurance certificate"]);
  });
  it("received only with a posted receipt for that arrival; a draft or another arrival's receipt keeps it waiting", () => {
    const rows = arrivalsRegister(
      [a({ id: "a1", number: "ARR-0001" }), a({ id: "a2", number: "ARR-0002" }), a({ id: "a3", number: "ARR-0003" })],
      [{ arrivalId: "a1", status: "posted" }, { arrivalId: "a2", status: "draft" }, { status: "posted" }],
      (id) => id,
      "",
      "",
    );
    expect(rows.map((r) => [r.number, r.received])).toEqual([
      ["ARR-0001", "Yes"],
      ["ARR-0002", "No"],
      ["ARR-0003", "No"],
    ]);
  });
  it("oldest first, local day bounds (00:30 IST first day in, 23:59 IST the day before out), date-only arrivals land on their own day", () => {
    const rows = arrivalsRegister(
      [a({ id: "x", number: "ARR-0003", arrivedAt: "2026-12-02" }), a({ id: "y", number: "ARR-0002", arrivedAt: "2026-11-30T19:00:00.000Z" }), a({ id: "z", number: "ARR-0001", arrivedAt: "2026-11-30T18:29:00.000Z" })],
      [],
      () => "PO",
      "2026-12-01",
      "2026-12-02",
    );
    expect(rows.map((r) => [r.number, r.date])).toEqual([
      ["ARR-0002", "2026-12-01"],
      ["ARR-0003", "2026-12-02"],
    ]);
    noText(rows);
  });
  it("does not mutate (or re-order) its inputs", () => {
    const arr = deepFreeze([a({ id: "b", arrivedAt: "2026-12-06T08:00:00.000Z" }), a({ id: "a", arrivedAt: "2026-12-05T08:00:00.000Z" })]);
    expect(() => arrivalsRegister(arr, [], (id) => id, "", "")).not.toThrow();
    expect((arr as { id: string }[]).map((x) => x.id)).toEqual(["b", "a"]);
  });
});

describe("putawayBacklog FIFO edges", () => {
  it("several receipts, then a partial putaway: the oldest leave first and age runs from the oldest still waiting", () => {
    const rows = putawayBacklog(
      [
        mv({ at: "2026-11-28T09:00:00Z", qty: 3 }),
        mv({ at: "2026-12-02T09:00:00Z", qty: 5 }),
        mv({ at: "2026-12-05T09:00:00Z", qty: 2 }),
        mv({ at: "2026-12-06T09:00:00Z", qty: -6 }),
        mv({ at: "2026-12-06T09:00:00Z", qty: 6, binId: "A-01" }),
      ],
      "loc-w",
      "2026-12-10",
    );
    expect(rows).toEqual([{ skuId: "sku-a-red-m", state: "ready", pieces: 4, ageDays: 8 }]);
  });
  it("putaway exactly consumes the oldest receipt: age runs from the next one", () => {
    const rows = putawayBacklog([mv({ at: "2026-12-01T09:00:00Z", qty: 3 }), mv({ at: "2026-12-04T09:00:00Z", qty: 1 }), mv({ at: "2026-12-05T09:00:00Z", qty: -3 })], "loc-w", "2026-12-10");
    expect(rows).toEqual([{ skuId: "sku-a-red-m", state: "ready", pieces: 1, ageDays: 6 }]);
  });
  it("the order of the ledger array does not matter (sorted by time)", () => {
    const rows = putawayBacklog([mv({ at: "2026-12-05T09:00:00Z", qty: -3 }), mv({ at: "2026-12-04T09:00:00Z", qty: 1 }), mv({ at: "2026-12-01T09:00:00Z", qty: 3 })], "loc-w", "2026-12-10");
    expect(rows[0].ageDays).toBe(6);
  });
  it("all binned leaves the SKU out", () => {
    expect(putawayBacklog([mv({ qty: 4 }), mv({ at: "2026-12-02T09:00:00Z", qty: -4 }), mv({ at: "2026-12-02T09:00:00Z", qty: 4, binId: "A-01" })], "loc-w", "2026-12-10")).toEqual([]);
  });
  it("lots are kept apart: putting one lot away does not age or shrink the other", () => {
    const rows = putawayBacklog(
      [mv({ at: "2026-11-01T09:00:00Z", qty: 2, lotId: "L1" }), mv({ at: "2026-12-05T09:00:00Z", qty: 3, lotId: "L2" }), mv({ at: "2026-12-06T09:00:00Z", qty: -2, lotId: "L1" })],
      "loc-w",
      "2026-12-10",
    );
    expect(rows).toEqual([{ skuId: "sku-a-red-m", state: "ready", pieces: 3, ageDays: 5 }]);
  });
  it("two lots both waiting give two rows, oldest first", () => {
    const rows = putawayBacklog([mv({ at: "2026-12-05T09:00:00Z", qty: 3, lotId: "L2" }), mv({ at: "2026-11-01T09:00:00Z", qty: 2, lotId: "L1" })], "loc-w", "2026-12-10");
    expect(rows.map((r) => [r.pieces, r.ageDays])).toEqual([
      [2, 39],
      [3, 5],
    ]);
  });
  it("ages across a month end and a year end in local days", () => {
    expect(putawayBacklog([mv({ at: "2026-11-30T10:00:00Z", qty: 1 })], "loc-w", "2026-12-01")[0].ageDays).toBe(1);
    expect(putawayBacklog([mv({ at: "2026-12-31T10:00:00Z", qty: 1 })], "loc-w", "2027-01-02")[0].ageDays).toBe(2);
  });
  it("a receipt at 00:30 IST (still the day before in UTC) is 0 days old that local day", () => {
    expect(putawayBacklog([mv({ at: "2026-11-30T19:00:00Z", qty: 1 })], "loc-w", "2026-12-01")[0].ageDays).toBe(0);
  });
  it("other places, binned stock and states outside put-away are ignored; held is its own row", () => {
    const rows = putawayBacklog(
      [mv({ qty: 5, locationId: "loc-other" }), mv({ qty: 2, binId: "A-01" }), mv({ qty: 1, state: "held", at: "2026-12-03T09:00:00Z" })],
      "loc-w",
      "2026-12-10",
    );
    expect(rows).toEqual([{ skuId: "sku-a-red-m", state: "held", pieces: 1, ageDays: 7 }]);
    noText(rows);
  });
  it("does not mutate (or re-order) its inputs", () => {
    const ledger = deepFreeze([mv({ id: "2", at: "2026-12-05T09:00:00Z", qty: 1 }), mv({ id: "1", at: "2026-12-01T09:00:00Z", qty: 2 })]);
    expect(() => putawayBacklog(ledger, "loc-w", "2026-12-10")).not.toThrow();
    expect((ledger as { id: string }[]).map((m) => m.id)).toEqual(["2", "1"]);
  });
});
