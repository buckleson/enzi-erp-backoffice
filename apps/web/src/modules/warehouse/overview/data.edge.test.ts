// S4.4.2 edges: the numbers behind the warehouse overview tiles (overviewNumbers) and the shared bin rules.
import type { Movement } from "@enzi/domain/stock/ledger";
import { binBreach, binUsage } from "@/src/modules/stock/locations/bin-rules";
import { overviewNumbers, type OverviewData } from "./data";

const W = "loc-w";
const empty: OverviewData = { warehouseId: W, bins: [], ledger: [], arrivals: [], receipts: [], transfers: [], batches: [], shipments: [], manifests: [], today: "2026-12-14" };
const n = (d: Partial<OverviewData>) => overviewNumbers({ ...empty, ...d });

const mv = (skuId: string, qty: number, o: Partial<Movement> = {}) =>
  ({ skuId, locationId: W, state: "ready", ownerId: "co-in", qty, kind: "receipt", ...o }) as unknown as Movement;
const inBin = (binId: string, skuId: string, qty: number, o: Partial<Movement> = {}) => mv(skuId, qty, { binId, ...o });

const ALL_DOCS = {
  commercialInvoice: true,
  packingList: true,
  transportDocument: true,
  certificateOfOrigin: true,
  billOfEntry: true,
  insurance: true,
  inspectionCertificate: true,
};
const arrival = (id: string, documents: Partial<typeof ALL_DOCS> = {}) => ({ id, documents }) as never;

/* ---------- To put away ---------- */

describe("To put away", () => {
  it("0 when nothing is unbinned", () => {
    expect(n({ ledger: [inBin("A-01", "sku-a-red-m", 4)] }).toPutAway).toBe(0);
  });
  it("1 for a single unbinned piece", () => {
    expect(n({ ledger: [mv("sku-a-red-m", 1)] }).toPutAway).toBe(1);
  });
  it("sums many unbinned rows across SKUs and putaway states, as a whole number", () => {
    const v = n({ ledger: [mv("sku-a-red-m", 3), mv("sku-a-red-l", 2, { state: "held" } as never), mv("sku-b-blue-s", 5, { state: "rework" } as never), mv("sku-a-red-m", -1)] }).toPutAway;
    expect(v).toBe(9);
    expect(Number.isInteger(v)).toBe(true);
  });
  it("ignores unbinned stock at another location", () => {
    expect(n({ ledger: [mv("sku-a-red-m", 7, { locationId: "loc-other" })] }).toPutAway).toBe(0);
  });
  it("is 0 with no warehouse, even if the ledger has unbinned stock", () => {
    expect(n({ warehouseId: undefined, ledger: [mv("sku-a-red-m", 7)] }).toPutAway).toBe(0);
  });
  it("has no float residue when 3-decimal quantities are summed across rows", () => {
    expect(n({ ledger: [mv("sku-a-red-m", 0.1), mv("sku-b-blue-m", 0.2)] }).toPutAway).toBe(0.3);
  });
});

/* ---------- Transfers to pick ---------- */

describe("Transfers to pick", () => {
  it.each([
    [[], 0],
    [[{ status: "requested" }], 1],
    [[{ status: "requested" }, { status: "requested" }, { status: "requested" }], 3],
  ])("counts requested transfers: %j -> %i", (transfers, want) => {
    expect(n({ transfers: transfers as never }).transfersToPick).toBe(want);
  });
  it("leaves out every other status", () => {
    const t = ["draft", "dispatched", "received", "closed", "cancelled", "Requested"].map((status) => ({ status }));
    expect(n({ transfers: t as never }).transfersToPick).toBe(0);
  });
  it("counts only open batches: 0 / 1 / many", () => {
    expect(n({ batches: [{ status: "picked" }] as never }).openBatches).toBe(0);
    expect(n({ batches: [{ status: "open" }, { status: "dispatched" }] as never }).openBatches).toBe(1);
    expect(n({ batches: [{ status: "open" }, { status: "open" }, { status: "open" }] as never }).openBatches).toBe(3);
  });
});

/* ---------- Next dispatch (pure, from today) ---------- */

describe("Next dispatch", () => {
  it.each([
    ["2026-12-15", "Tue", "2026-12-15"], // Tuesday: that same day
    ["2026-12-18", "Fri", "2026-12-18"], // Friday: that same day
    ["2026-12-19", "Tue", "2026-12-22"], // Saturday: the coming Tuesday
    ["2026-12-20", "Tue", "2026-12-22"], // Sunday
    ["2026-12-14", "Tue", "2026-12-15"], // Monday
    ["2026-12-16", "Fri", "2026-12-18"], // Wednesday
    ["2026-12-30", "Fri", "2027-01-01"], // across the year end
  ])("today %s -> %s %s", (today, day, date) => {
    expect(n({ today }).nextDispatch).toEqual({ day, date });
  });
});

/* ---------- Online orders / packed not on a manifest / couriers ---------- */

describe("Online orders to pick", () => {
  it("counts shipments in pick only: 0 / 1 / many", () => {
    expect(n({ shipments: [{ id: "a", status: "packed" }] as never }).onlineToPick).toBe(0);
    expect(n({ shipments: [{ id: "a", status: "pick" }, { id: "b", status: "shipped" }] as never }).onlineToPick).toBe(1);
    expect(n({ shipments: ["a", "b", "c", "d"].map((id) => ({ id, status: "pick" })) as never }).onlineToPick).toBe(4);
  });
});

describe("Packed, not on a manifest", () => {
  it("0 when every packed shipment is on an open manifest", () => {
    const v = n({ shipments: [{ id: "a", status: "packed" }, { id: "b", status: "packed" }] as never, manifests: [{ status: "open", courier: "DTDC", shipmentIds: ["a", "b"] }] as never });
    expect(v.packedNotManifested).toBe(0);
  });
  it("1 when one packed shipment is on no manifest", () => {
    const v = n({ shipments: [{ id: "a", status: "packed" }, { id: "b", status: "pick" }] as never });
    expect(v.packedNotManifested).toBe(1);
  });
  it("many: an id on an open manifest is matched exactly, not by prefix", () => {
    const v = n({
      shipments: [{ id: "shp-1", status: "packed" }, { id: "shp-10", status: "packed" }, { id: "shp-11", status: "packed" }] as never,
      manifests: [{ status: "open", courier: "DTDC", shipmentIds: ["shp-1"] }] as never,
    });
    expect(v.packedNotManifested).toBe(2);
  });
  it("a shipped shipment on no manifest is not counted", () => {
    expect(n({ shipments: [{ id: "a", status: "shipped" }] as never }).packedNotManifested).toBe(0);
  });
});

describe("Open manifests by courier", () => {
  it("none when there are no manifests or only closed ones", () => {
    expect(n({}).openManifestsByCourier).toEqual([]);
    expect(n({ manifests: [{ status: "closed", courier: "DTDC", shipmentIds: [] }, { status: "closed", courier: "Delhivery", shipmentIds: [] }] as never }).openManifestsByCourier).toEqual([]);
  });
  it("one courier with one open manifest", () => {
    expect(n({ manifests: [{ status: "open", courier: "DTDC", shipmentIds: [] }] as never }).openManifestsByCourier).toEqual([{ courier: "DTDC", count: 1 }]);
  });
  it("groups many open manifests by courier and leaves out closed ones", () => {
    const v = n({
      manifests: [
        { status: "open", courier: "DTDC", shipmentIds: [] },
        { status: "open", courier: "Delhivery", shipmentIds: [] },
        { status: "open", courier: "DTDC", shipmentIds: [] },
        { status: "closed", courier: "DTDC", shipmentIds: [] },
        { status: "closed", courier: "Blue Dart", shipmentIds: [] },
      ] as never,
    });
    expect(v.openManifestsByCourier).toEqual(expect.arrayContaining([{ courier: "DTDC", count: 2 }, { courier: "Delhivery", count: 1 }]));
    expect(v.openManifestsByCourier).toHaveLength(2);
  });
  it("a packed shipment only on a closed manifest is not on an open one", () => {
    const v = n({ shipments: [{ id: "a", status: "packed" }] as never, manifests: [{ status: "closed", courier: "DTDC", shipmentIds: ["a"] }] as never });
    expect(v.packedNotManifested).toBe(1);
  });
});

/* ---------- Bins breaking their rules ---------- */

describe("Bins breaking their rules", () => {
  it("exactly at max is not a breach", () => {
    expect(n({ bins: [{ code: "A-01", maxPieces: 5 }], ledger: [inBin("A-01", "sku-a-red-m", 5)] }).binBreaches).toBe(0);
  });
  it("max + 1 is a breach", () => {
    expect(n({ bins: [{ code: "A-01", maxPieces: 5 }], ledger: [inBin("A-01", "sku-a-red-m", 6)] }).binBreaches).toBe(1);
  });
  it("pieces moved out back to max clear the breach", () => {
    expect(n({ bins: [{ code: "A-01", maxPieces: 5 }], ledger: [inBin("A-01", "sku-a-red-m", 6), inBin("A-01", "sku-a-red-m", -1)] }).binBreaches).toBe(0);
  });
  it("one-style bin holding two sizes of the same style-colour is not a breach", () => {
    expect(n({ bins: [{ code: "A-01", oneStyleColour: true }], ledger: [inBin("A-01", "sku-a-red-m", 1), inBin("A-01", "sku-a-red-l", 1)] }).binBreaches).toBe(0);
  });
  it("one-style bin holding two colours is a breach", () => {
    expect(n({ bins: [{ code: "A-01", oneStyleColour: true }], ledger: [inBin("A-01", "sku-a-red-m", 1), inBin("A-01", "sku-a-blue-m", 1)] }).binBreaches).toBe(1);
  });
  it("two colours in a bin without the one-style rule is not a breach", () => {
    expect(n({ bins: [{ code: "A-01" }], ledger: [inBin("A-01", "sku-a-red-m", 1), inBin("A-01", "sku-a-blue-m", 1)] }).binBreaches).toBe(0);
  });
  it("a bin both over and mixed is counted once; many breaching bins are each counted", () => {
    const v = n({
      bins: [{ code: "A-01", maxPieces: 1, oneStyleColour: true }, { code: "A-02", maxPieces: 2 }, { code: "A-03", oneStyleColour: true }, { code: "A-04", maxPieces: 9 }],
      ledger: [inBin("A-01", "sku-a-red-m", 1), inBin("A-01", "sku-a-blue-m", 1), inBin("A-02", "sku-a-red-m", 3), inBin("A-03", "sku-b-red-m", 1), inBin("A-03", "sku-c-red-m", 1), inBin("A-04", "sku-a-red-m", 9)],
    });
    expect(v.binBreaches).toBe(3);
  });
  it("the same bin code at another location does not count toward this warehouse's bin", () => {
    expect(n({ bins: [{ code: "A-01", maxPieces: 1 }], ledger: [inBin("A-01", "sku-a-red-m", 1), inBin("A-01", "sku-a-red-m", 5, { locationId: "loc-other" })] }).binBreaches).toBe(0);
  });
  it("stock in several states is counted together against the max", () => {
    expect(n({ bins: [{ code: "A-01", maxPieces: 2 }], ledger: [inBin("A-01", "sku-a-red-m", 2), inBin("A-01", "sku-a-red-m", 1, { state: "held" } as never)] }).binBreaches).toBe(1);
  });
  it("stock in a bin that is not in the bin list is ignored", () => {
    expect(n({ bins: [], ledger: [inBin("Z-99", "sku-a-red-m", 999)] }).binBreaches).toBe(0);
  });
});

describe("binUsage / binBreach (shared with location detail)", () => {
  const row = (binId: string | undefined, skuId: string, qty: number) => ({ skuId, locationId: W, ...(binId ? { binId } : {}), state: "ready" as const, ownerId: "co-in", qty, negative: qty < 0 });

  it("no rows: an empty map; a missing usage is 0 pieces and no breach", () => {
    expect(binUsage([]).size).toBe(0);
    expect(binBreach({ maxPieces: 1, oneStyleColour: true }, undefined)).toEqual({ over: 0, mixed: false });
  });
  it("skips unbinned, zero and negative rows", () => {
    const u = binUsage([row(undefined, "sku-a-red-m", 4), row("A-01", "sku-a-red-m", 0), row("A-01", "sku-a-blue-m", -2), row("A-01", "sku-a-red-l", 3)]);
    expect([...u.keys()]).toEqual(["A-01"]);
    expect(u.get("A-01")).toEqual({ pieces: 3, styleColours: 1 });
  });
  it("at max: over 0; max + 1: over 1", () => {
    expect(binBreach({ maxPieces: 5 }, { pieces: 5, styleColours: 1 }).over).toBe(0);
    expect(binBreach({ maxPieces: 5 }, { pieces: 6, styleColours: 1 }).over).toBe(1);
  });
  it("one style-colour exactly is not mixed; two is", () => {
    expect(binBreach({ oneStyleColour: true }, { pieces: 2, styleColours: 1 }).mixed).toBe(false);
    expect(binBreach({ oneStyleColour: true }, { pieces: 2, styleColours: 2 }).mixed).toBe(true);
  });
  it("an unparseable SKU id counts as its own style-colour", () => {
    expect(binUsage([row("A-01", "weird", 1), row("A-01", "sku-a-red-m", 1)]).get("A-01")!.styleColours).toBe(2);
  });
});

/* ---------- Arrivals waiting ---------- */

describe("Arrivals waiting", () => {
  it("0 when there are no arrivals", () => {
    expect(n({}).arrivalsWaiting).toBe(0);
    expect(n({}).documentsMissing).toBe(0);
  });
  it("1 arrival with every document has 0 missing", () => {
    const v = n({ arrivals: [arrival("arr-1", ALL_DOCS)] });
    expect(v).toMatchObject({ arrivalsWaiting: 1, documentsMissing: 0 });
  });
  it("an arrival with no documents has all 7 missing", () => {
    expect(n({ arrivals: [arrival("arr-1")] }).documentsMissing).toBe(7);
  });
  it("a received arrival (posted receipt) is left out, with its missing documents", () => {
    const v = n({
      arrivals: [arrival("arr-1"), arrival("arr-2", { ...ALL_DOCS, insurance: false })],
      receipts: [{ arrivalId: "arr-1", status: "posted" }],
    });
    expect(v).toMatchObject({ arrivalsWaiting: 1, documentsMissing: 1 });
  });
  it("a draft receipt does not make the arrival received", () => {
    expect(n({ arrivals: [arrival("arr-1", ALL_DOCS)], receipts: [{ arrivalId: "arr-1", status: "draft" }] }).arrivalsWaiting).toBe(1);
  });
  it("a posted receipt for another arrival, or with no arrival, does not count", () => {
    const v = n({ arrivals: [arrival("arr-1", ALL_DOCS)], receipts: [{ arrivalId: "arr-2", status: "posted" }, { status: "posted" }] });
    expect(v.arrivalsWaiting).toBe(1);
  });
  it("many: sums missing documents across waiting arrivals only", () => {
    const v = n({
      arrivals: [arrival("a1", { ...ALL_DOCS, packingList: false }), arrival("a2", { commercialInvoice: true }), arrival("a3")],
      receipts: [{ arrivalId: "a3", status: "posted" }],
    });
    expect(v).toMatchObject({ arrivalsWaiting: 2, documentsMissing: 1 + 6 });
  });
});

/* ---------- whole result ---------- */

describe("every number is a finite whole number for whole-piece inputs", () => {
  it("no NaN, no undefined, no fractions", () => {
    const v = n({
      bins: [{ code: "A-01", maxPieces: 2 }],
      ledger: [mv("sku-a-red-m", 3), inBin("A-01", "sku-a-red-m", 3)],
      arrivals: [arrival("a1")],
      transfers: [{ status: "requested" }] as never,
      batches: [{ status: "open" }] as never,
      shipments: [{ id: "s", status: "packed" }] as never,
      manifests: [{ status: "open", courier: "DTDC", shipmentIds: [] }] as never,
    });
    const { nextDispatch, openManifestsByCourier, ...nums } = v;
    for (const [k, x] of Object.entries(nums)) expect(Number.isInteger(x), k).toBe(true);
    for (const c of openManifestsByCourier) expect(Number.isInteger(c.count)).toBe(true);
    expect(nextDispatch.date).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
