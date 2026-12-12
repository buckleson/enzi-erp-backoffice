import { balances, reverse, type Movement } from "@enzi/domain/stock/ledger";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import orderSeed from "@/src/data/seed/selling/order-movements.json";
import shippedSeed from "@/src/data/seed/selling/shipped-movements.json";
import posSeed from "@/src/data/seed/selling/pos-movements.json";
import returnSeed from "@/src/data/seed/selling/return-movements.json";
import openingSeed from "@/src/data/seed/stock/movements.json";
import historySeed from "@/src/data/seed/stock/sales-history-movements.json";
import receiptSeed from "@/src/data/seed/stock/receipt-movements.json";
import transferSeed from "@/src/data/seed/stock/transfer-movements.json";
import putawaySeed from "@/src/data/seed/warehouse/putaway-movements.json";
import { AGEING_BUCKETS, ageingRows, upTo } from "./aggregate";

// Ages are whole LOCAL days; ENZI works in IST. Pin the zone so the day boundary is the Indian one.
const ORIGINAL_TZ = process.env.TZ;
beforeAll(() => {
  process.env.TZ = "Asia/Kolkata";
});
afterAll(() => {
  if (ORIGINAL_TZ === undefined) delete process.env.TZ;
  else process.env.TZ = ORIGINAL_TZ;
});

const DAY = 86_400_000;
const AS_OF = "2026-12-10";
/** The local day `n` days before `asOf`. */
const daysBefore = (n: number, asOf = AS_OF) => new Date(Date.parse(`${asOf}T00:00:00Z`) - n * DAY).toISOString().slice(0, 10);
/** 00:30 IST on a local day = 19:00 UTC the day before. */
const at0030 = (day: string) => new Date(Date.parse(`${day}T00:00:00Z`) - 5.5 * 3_600_000 + 30 * 60_000).toISOString();
/** 23:30 IST on a local day = 18:00 UTC the same day. */
const at2330 = (day: string) => `${day}T18:00:00.000Z`;

let n = 0;
const mv = (o: Partial<Movement>): Movement => {
  const at = o.at ?? at0030("2026-12-01");
  return { id: `e${n++}`, at, createdAt: at, updatedAt: at, skuId: "sku-a", locationId: "loc-x", state: "ready", ownerId: "co-in", qty: 1, kind: "receipt", by: "t", ...o };
};
const on = (day: string, qty: number, o: Partial<Movement> = {}) => mv({ at: at0030(day), qty, ...o });
const rowOf = (ms: Movement[], asOf = AS_OF, f = {}) => ageingRows(ms, asOf, f);

describe("AGEING_BUCKETS", () => {
  it("are 0-30, 31-60, 61-90, 90+ in that order", () => {
    expect([...AGEING_BUCKETS]).toEqual(["0-30", "31-60", "61-90", "90+"]);
  });
});

describe("ages at the bucket edges (local IST days, movement at 00:30 IST)", () => {
  it("the zone is pinned to IST", () => {
    expect(new Date(at0030("2026-12-02")).getDate()).toBe(2);
  });
  it.each([
    [0, 0],
    [30, 0],
    [31, 1],
    [60, 1],
    [61, 2],
    [90, 2],
    [91, 3],
    [400, 3],
  ])("a layer %i days old lands in bucket %i", (age, bucket) => {
    const [r] = rowOf([on(daysBefore(age), 7)]);
    const want = [0, 0, 0, 0];
    want[bucket] = 7;
    expect(r.buckets).toEqual(want);
    expect(r.total).toBe(7);
  });
  it("00:30 IST counts as that local day, not the UTC day before (30 days, not 31)", () => {
    const day = daysBefore(30);
    const m = on(day, 2);
    expect(m.at.slice(0, 10)).toBe(daysBefore(31)); // the UTC date is one day earlier
    expect(rowOf([m])[0].buckets).toEqual([2, 0, 0, 0]);
  });
  it("a movement at 23:30 IST on the as-of day is included at age 0; 00:30 IST the next day is not", () => {
    expect(rowOf([mv({ at: at2330(AS_OF), qty: 3 })])).toEqual([{ skuId: "sku-a", locationId: "loc-x", buckets: [3, 0, 0, 0], total: 3 }]);
    expect(rowOf([on("2026-12-11", 3)])).toEqual([]);
  });
  it("as of a date before any movement is empty", () => {
    expect(rowOf([on("2026-11-01", 5)], "2026-10-31")).toEqual([]);
    expect(rowOf([], AS_OF)).toEqual([]);
  });
  it("an empty as-of date shows nothing (cleared date input)", () => {
    expect(rowOf([on("2026-11-01", 5)], "")).toEqual([]);
  });
  it("an as-of in the past ignores later movements, both arrivals and departures", () => {
    const ms = [on("2026-08-01", 10, { kind: "opening" }), on("2026-11-20", 5), on("2026-12-05", -12, { kind: "sale" })];
    // 2026-11-20 is 10 days old, 2026-08-01 is 121 days old; the 5 Dec sale is after the as-of date
    expect(rowOf(ms, "2026-11-30")[0]).toMatchObject({ buckets: [5, 0, 0, 10], total: 15 });
  });
});

describe("FIFO and totals", () => {
  it("partial consumption across three layers leaves the newest", () => {
    const ms = [on(daysBefore(100), 4, { kind: "opening" }), on(daysBefore(70), 4), on(daysBefore(10), 4), on(daysBefore(5), -6, { kind: "sale" })];
    expect(rowOf(ms)[0].buckets).toEqual([4, 0, 2, 0]);
  });
  it("two departures consume across layers in order", () => {
    const ms = [on(daysBefore(95), 3), on(daysBefore(45), 3), on(daysBefore(20), -2, { kind: "sale" }), on(daysBefore(1), -2, { kind: "transfer-out" })];
    expect(rowOf(ms)[0].buckets).toEqual([0, 2, 0, 0]);
  });
  it("input order does not matter: the ledger is sorted by time", () => {
    const ms = [on(daysBefore(100), 4, { kind: "opening" }), on(daysBefore(70), 4), on(daysBefore(10), 4), on(daysBefore(5), -6, { kind: "sale" })];
    expect(rowOf([...ms].reverse())).toEqual(rowOf(ms));
  });
  it("selling everything leaves no row (zero rows are dropped)", () => {
    expect(rowOf([on(daysBefore(40), 5), on(daysBefore(3), -5, { kind: "sale" })])).toEqual([]);
  });
  it("selling more than on hand leaves no row and no negative bucket", () => {
    expect(rowOf([on(daysBefore(40), 5), on(daysBefore(3), -8, { kind: "sale" })])).toEqual([]);
  });
  it("a departure with no layer waits, and cancels the next arrival only up to what is owed", () => {
    const ms = [on(daysBefore(50), -3, { kind: "sale" }), on(daysBefore(40), 2), on(daysBefore(5), 4)];
    // owe 3; 2 cancelled; 1 of the 4 cancelled -> 3 left at 5 days
    expect(rowOf(ms)[0]).toMatchObject({ buckets: [3, 0, 0, 0], total: 3 });
  });
  it("stock at several places is kept apart and sorted by place then SKU", () => {
    const ms = [on(daysBefore(5), 2, { locationId: "loc-z" }), on(daysBefore(70), 3, { locationId: "loc-a", skuId: "sku-b" }), on(daysBefore(70), 1, { locationId: "loc-a" })];
    expect(rowOf(ms).map((r) => [r.locationId, r.skuId, r.total])).toEqual([
      ["loc-a", "sku-a", 1],
      ["loc-a", "sku-b", 3],
      ["loc-z", "sku-a", 2],
    ]);
  });
  it("a sale at one place does not consume another place's layers", () => {
    const ms = [on(daysBefore(100), 5, { locationId: "loc-a" }), on(daysBefore(10), 5, { locationId: "loc-b" }), on(daysBefore(2), -5, { locationId: "loc-b", kind: "sale" })];
    expect(rowOf(ms)).toEqual([{ skuId: "sku-a", locationId: "loc-a", buckets: [0, 0, 0, 5], total: 5 }]);
  });
  it("lots of one SKU at one place are MERGED into one row (FIFO across lots)", () => {
    const ms = [on(daysBefore(100), 2, { lotId: "L1" }), on(daysBefore(10), 2, { lotId: "L2" }), on(daysBefore(1), -1, { lotId: "L2", kind: "sale" })];
    // the sale is of lot L2 but FIFO takes from the older L1 layer: one row, 1 old + 2 new
    expect(rowOf(ms)).toEqual([{ skuId: "sku-a", locationId: "loc-x", buckets: [2, 0, 0, 1], total: 3 }]);
  });
  it("whole pieces in give whole pieces out", () => {
    const ms = [on(daysBefore(100), 7), on(daysBefore(50), 3), on(daysBefore(1), -4, { kind: "sale" })];
    for (const b of rowOf(ms)[0].buckets) expect(Number.isInteger(b)).toBe(true);
  });
  it("3-decimal quantities leave no floating-point residue", () => {
    const ms = [on(daysBefore(5), 0.1), on(daysBefore(4), 0.2), on(daysBefore(3), -0.15, { kind: "adjustment" })];
    expect(rowOf(ms)[0]).toMatchObject({ buckets: [0.15, 0, 0, 0], total: 0.15 });
  });
  it("the place filter keeps only that place, and an unknown place gives nothing", () => {
    const ms = [on(daysBefore(5), 2, { locationId: "loc-a" }), on(daysBefore(5), 3, { locationId: "loc-b" })];
    expect(rowOf(ms, AS_OF, { locationId: "loc-b" }).map((r) => r.locationId)).toEqual(["loc-b"]);
    expect(rowOf(ms, AS_OF, { locationId: "loc-none" })).toEqual([]);
    expect(rowOf(ms, AS_OF, { locationId: "" })).toHaveLength(2);
  });
});

describe("movement kinds", () => {
  it("on-the-way stock is excluded until it arrives, then dated at arrival", () => {
    const ms = [
      on(daysBefore(80), 5, { kind: "transfer-in", state: "on-the-way", refId: "t1" }),
      on(daysBefore(20), -5, { kind: "state-change", state: "on-the-way", refId: "t1" }),
      on(daysBefore(20), 5, { kind: "state-change", state: "ready", refId: "t1" }),
    ];
    expect(rowOf(ms, daysBefore(21))).toEqual([]);
    expect(rowOf(ms)[0].buckets).toEqual([5, 0, 0, 0]);
  });
  it("a short receipt of a transfer (part ready, part rejected) counts every received piece at arrival", () => {
    const ms = [
      on(daysBefore(40), 5, { kind: "transfer-in", state: "on-the-way", refId: "t2" }),
      on(daysBefore(35), -5, { kind: "state-change", state: "on-the-way", refId: "t2" }),
      on(daysBefore(35), 4, { kind: "state-change", state: "ready", refId: "t2" }),
      on(daysBefore(35), 1, { kind: "state-change", state: "rejected", refId: "t2" }),
    ];
    expect(rowOf(ms)[0]).toMatchObject({ buckets: [0, 5, 0, 0], total: 5 });
  });
  it.each(["held", "rejected", "reserved", "awaiting-inspection", "rework"] as const)("%s stock is included", (state) => {
    expect(rowOf([on(daysBefore(65), 2, { state })])[0]).toMatchObject({ buckets: [0, 0, 2, 0], total: 2 });
  });
  it("a bin-move does not reset age", () => {
    const ms = [on(daysBefore(120), 4, { kind: "opening" }), on(daysBefore(1), -4, { kind: "bin-move", refId: "b" }), on(daysBefore(1), 4, { kind: "bin-move", binId: "A-01", refId: "b" })];
    expect(rowOf(ms)[0].buckets).toEqual([0, 0, 0, 4]);
  });
  it("a bin-move listed before its source leg (+ then -) still does not reset age", () => {
    const ms = [on(daysBefore(120), 4, { kind: "opening" }), on(daysBefore(1), 4, { kind: "bin-move", binId: "A-01", refId: "b" }), on(daysBefore(1), -4, { kind: "bin-move", refId: "b" })];
    expect(rowOf(ms)[0].buckets).toEqual([0, 0, 0, 4]);
  });
  it("an owner change does not reset age", () => {
    const ms = [on(daysBefore(70), 3), on(daysBefore(2), -3, { kind: "owner-change", refId: "o" }), on(daysBefore(2), 3, { kind: "owner-change", ownerId: "co-sg", refId: "o" })];
    expect(rowOf(ms)[0].buckets).toEqual([0, 0, 3, 0]);
  });
  it("a sale reservation (ready -> reserved) does not reset age, and the shipped sale then takes the oldest", () => {
    const ms = [
      on(daysBefore(95), 2),
      on(daysBefore(10), 2),
      on(daysBefore(3), -1, { kind: "sale-reservation", refId: "so" }),
      on(daysBefore(3), 1, { kind: "sale-reservation", state: "reserved", refId: "so" }),
    ];
    expect(rowOf(ms)[0].buckets).toEqual([2, 0, 0, 2]);
    const shipped = [...ms, on(daysBefore(1), -1, { kind: "sale", state: "reserved" })];
    expect(rowOf(shipped)[0].buckets).toEqual([2, 0, 0, 1]);
  });
  it("a sale return makes a new layer at the return date (awaiting inspection counts)", () => {
    const ms = [on(daysBefore(100), 2), on(daysBefore(50), -2, { kind: "sale" }), on(daysBefore(4), 1, { kind: "sale-return", state: "awaiting-inspection" })];
    expect(rowOf(ms)[0]).toMatchObject({ buckets: [1, 0, 0, 0], total: 1 });
  });
  it("inspecting a return (awaiting-inspection -> ready) does not reset its age", () => {
    const ms = [
      on(daysBefore(45), 1, { kind: "sale-return", state: "awaiting-inspection" }),
      on(daysBefore(1), -1, { kind: "state-change", state: "awaiting-inspection", refId: "i" }),
      on(daysBefore(1), 1, { kind: "state-change", state: "ready", refId: "i" }),
    ];
    expect(rowOf(ms)[0].buckets).toEqual([0, 1, 0, 0]);
  });
  it("a negative reversal takes the oldest layer; a positive one is a new layer at the reversal date (accepted)", () => {
    const old = on(daysBefore(100), 3, { kind: "opening" });
    const recent = on(daysBefore(10), 3);
    const undoRecent = { ...reverse(recent, "t", "x", at0030(daysBefore(5))), id: "rv1", createdAt: "t", updatedAt: "t" } as Movement;
    expect(rowOf([old, recent, undoRecent])[0].buckets).toEqual([3, 0, 0, 0]); // the 100-day layer went, not the 10-day one
    const sale = on(daysBefore(60), -3, { kind: "sale" });
    const undoSale = { ...reverse(sale, "t", "x", at0030(daysBefore(2))), id: "rv2", createdAt: "t", updatedAt: "t" } as Movement;
    expect(rowOf([old, sale, undoSale])[0].buckets).toEqual([3, 0, 0, 0]);
  });
  it("reversing a bin-move (two reversal legs) re-dates the pieces at the reversal date (follows from the accepted reversal rule)", () => {
    const open = on(daysBefore(120), 4, { kind: "opening" });
    const a = on(daysBefore(30), -4, { kind: "bin-move", refId: "b" });
    const b = on(daysBefore(30), 4, { kind: "bin-move", binId: "A-01", refId: "b" });
    const legs = [a, b].map((l, i) => ({ ...reverse(l, "t", "x", at0030(daysBefore(1))), id: `rvb${i}`, createdAt: `t${i}`, updatedAt: "t" }) as Movement);
    expect(rowOf([open, a, b, ...legs])[0]).toMatchObject({ buckets: [4, 0, 0, 0], total: 4 });
  });
});

/** Counted on-hand per SKU x place (every state except on-the-way). */
const countedOnHand = (ms: readonly Movement[], asOf: string) => {
  const out = new Map<string, number>();
  for (const b of balances(upTo(ms, asOf))) {
    if (b.state === "on-the-way") continue;
    const k = `${b.skuId}|${b.locationId}`;
    out.set(k, Math.round(((out.get(k) ?? 0) + b.qty) * 1000) / 1000);
  }
  return out;
};

describe("property: totals = counted on-hand, from the real seed ledger", () => {
  const seed = [...openingSeed, ...transferSeed, ...receiptSeed, ...orderSeed, ...shippedSeed, ...posSeed, ...returnSeed, ...putawaySeed, ...historySeed].map(
    (m, i) => ({ createdAt: `c${String(i).padStart(6, "0")}`, updatedAt: "t", ...m }) as Movement,
  );
  let s = 12345;
  const rand = () => {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  const asOfs = ["2026-11-01", "2026-12-01", "2026-12-11", "2027-06-30"];

  it("the seed ledger is not empty", () => {
    expect(seed.length).toBeGreaterThan(20);
  });

  it("every row's buckets sum to its total, and each total equals counted on-hand per SKU x place (full ledger)", () => {
    for (const asOf of asOfs) {
      const want = countedOnHand(seed, asOf);
      const rows = ageingRows(seed, asOf);
      for (const r of rows) {
        expect(Math.round(r.buckets.reduce((a, b) => a + b, 0) * 1000) / 1000).toBe(r.total);
        expect(r.buckets.every((b) => b >= 0 && Number.isFinite(b))).toBe(true);
        expect(r.total).toBe(want.get(`${r.skuId}|${r.locationId}`));
      }
      const positive = [...want.entries()].filter(([, q]) => q > 0).map(([k]) => k).sort();
      expect(rows.map((r) => `${r.skuId}|${r.locationId}`).sort()).toEqual(positive);
    }
  });

  it("holds for 40 random subsets in random order (out-of-order data included)", () => {
    for (let t = 0; t < 40; t++) {
      const subset = seed.filter(() => rand() < 0.6).sort(() => rand() - 0.5);
      const asOf = asOfs[t % asOfs.length];
      const want = countedOnHand(subset, asOf);
      const got = new Map(ageingRows(subset, asOf).map((r) => [`${r.skuId}|${r.locationId}`, r.total]));
      for (const [k, q] of want) expect(got.get(k) ?? 0).toBe(q > 0 ? q : 0);
      for (const [k, q] of got) expect(q).toBe(want.get(k));
    }
  });

  it("the place filter gives the same rows as filtering the unfiltered result", () => {
    const all = ageingRows(seed, "2026-12-11");
    for (const loc of new Set(seed.map((m) => m.locationId))) {
      expect(ageingRows(seed, "2026-12-11", { locationId: loc })).toEqual(all.filter((r) => r.locationId === loc));
    }
  });
});
