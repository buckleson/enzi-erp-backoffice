import { MOVEMENT_KINDS, balances, reverse, validateMovementBatch, type Movement, type NewMovement } from "@enzi/domain/stock/ledger";
import { describe, expect, it } from "vitest";
import { isReversed, reversalLegs, reversible } from "./aggregate";

const AT = "2026-12-10T09:00:00.000Z";
const mv = (o: Partial<Movement>): Movement => ({
  id: "m", at: AT, skuId: "sku-a", locationId: "loc-s", state: "ready", ownerId: "co-in", qty: 1, kind: "adjustment", by: "t", createdAt: "t", updatedAt: "t", ...o,
});
let n = 0;
/** Stamps new movements as the repository would. */
const stamp = (batch: readonly NewMovement[]): Movement[] => batch.map((m) => ({ ...m, id: `w${++n}`, createdAt: AT, updatedAt: AT }));
const legsOf = (m: Movement, ledger: Movement[]) => reversalLegs(m, ledger).map((l) => reverse(l, "Tester", "why", AT));
const bal = (ledger: readonly Movement[]) => balances(ledger).map((r) => [r.skuId, r.locationId, r.binId ?? "", r.lotId ?? "", r.state, r.qty].join("|")).sort();

describe("reversible: every movement kind", () => {
  it.each(MOVEMENT_KINDS.map((k) => [k, k === "adjustment" || k === "opening" || k === "bin-move"] as const))("%s -> %s", (kind, ok) => {
    expect(reversible(kind)).toBe(ok);
  });
});

describe("reversalLegs", () => {
  it("is the movement alone for adjustment and opening, even when they carry a refId shared by a bin-move", () => {
    const bm = mv({ id: "b1", kind: "bin-move", refId: "x", qty: -1 });
    const adj = mv({ id: "a1", kind: "adjustment", refId: "x" });
    const op = mv({ id: "o1", kind: "opening", refId: "x" });
    expect(reversalLegs(adj, [bm, adj, op])).toEqual([adj]);
    expect(reversalLegs(op, [bm, adj, op])).toEqual([op]);
  });

  it("is both legs of a paired bin-move, starting from either leg", () => {
    const a = mv({ id: "a", kind: "bin-move", refId: "p", qty: -2 });
    const b = mv({ id: "b", kind: "bin-move", refId: "p", qty: 2, binId: "B" });
    const other = mv({ id: "o", kind: "bin-move", refId: "q", qty: 2 });
    expect(reversalLegs(a, [a, b, other]).map((x) => x.id).sort()).toEqual(["a", "b"]);
    expect(reversalLegs(b, [a, b, other]).map((x) => x.id).sort()).toEqual(["a", "b"]);
  });

  it("is the single leg when a bin-move has no refId (and does not pick up other refId-less bin-moves)", () => {
    const a = mv({ id: "a", kind: "bin-move", qty: -2 });
    const b = mv({ id: "b", kind: "bin-move", qty: 2, binId: "B" });
    expect(reversalLegs(a, [a, b])).toEqual([a]);
  });

  it("does not include a reversal row that shares the refId", () => {
    const a = mv({ id: "a", kind: "bin-move", refId: "p", qty: -2 });
    const r = mv({ id: "r", kind: "reversal", refId: "p", qty: 2 });
    expect(reversalLegs(a, [a, r]).map((x) => x.id)).toEqual(["a"]);
  });

  it("is only the pair, when one multi-line bin move or several releases share a refId (pair = same SKU/state/place)", () => {
    // planBinMove writes every line of one move under one refId; inspection release writes `rel-<receipt>` for every SKU and every later release.
    const a1 = mv({ id: "a1", kind: "bin-move", refId: "rel-r1", skuId: "sku-a", qty: -2, binId: "A" });
    const a2 = mv({ id: "a2", kind: "bin-move", refId: "rel-r1", skuId: "sku-a", qty: 2 });
    const b1 = mv({ id: "b1", kind: "bin-move", refId: "rel-r1", skuId: "sku-b", qty: -5, binId: "A" });
    const b2 = mv({ id: "b2", kind: "bin-move", refId: "rel-r1", skuId: "sku-b", qty: 5 });
    expect(reversalLegs(a1, [a1, a2, b1, b2]).map((x) => x.id).sort()).toEqual(["a1", "a2"]);
  });
});

describe("isReversed", () => {
  it("is false on an empty ledger and for a movement without any reversal", () => {
    const a = mv({ id: "a" });
    expect(isReversed(a, [])).toBe(false);
    expect(isReversed(a, [a, mv({ id: "z", kind: "reversal", refId: "other" })])).toBe(false);
  });

  it("ignores a reversal without a refId and a non-reversal movement whose refId is the id", () => {
    const a = mv({ id: "a" });
    expect(isReversed(a, [a, mv({ id: "r", kind: "reversal" }), mv({ id: "s", kind: "sale", refId: "a" })])).toBe(false);
  });

  it("marks both legs of a bin-move pair when either leg was reversed", () => {
    const a = mv({ id: "a", kind: "bin-move", refId: "p", qty: -2 });
    const b = mv({ id: "b", kind: "bin-move", refId: "p", qty: 2, binId: "B" });
    for (const reversedId of ["a", "b"]) {
      const ledger = [a, b, mv({ id: "r", kind: "reversal", refId: reversedId })];
      expect(isReversed(a, ledger)).toBe(true);
      expect(isReversed(b, ledger)).toBe(true);
    }
  });

  it("a reversal row is itself never reported reversed by its own refId", () => {
    const a = mv({ id: "a" });
    const r = mv({ id: "r", kind: "reversal", refId: "a", qty: -1 });
    expect(isReversed(r, [a, r])).toBe(false);
  });

  it("a later bin-move pair that reuses a refId (second inspection release) is not already reversed", () => {
    const first = [mv({ id: "a1", kind: "bin-move", refId: "rel-r1", qty: -2, binId: "A" }), mv({ id: "a2", kind: "bin-move", refId: "rel-r1", qty: 2 })];
    const rev = mv({ id: "r", kind: "reversal", refId: "a1", qty: 2, binId: "A" });
    const later = [mv({ id: "c1", kind: "bin-move", refId: "rel-r1", qty: -4, binId: "A", state: "held" }), mv({ id: "c2", kind: "bin-move", refId: "rel-r1", qty: 4, state: "held" })];
    expect(isReversed(later[0], [...first, rev, ...later])).toBe(false);
  });
});

describe("reversal outcomes through reverse() + validateMovementBatch", () => {
  it("a positive adjustment: reversal is negative, balance returns to before", () => {
    const base = [mv({ id: "o", kind: "opening", qty: 5 })];
    const adj = mv({ id: "a", qty: 3 });
    const batch = legsOf(adj, [...base, adj]);
    expect(batch).toEqual([expect.objectContaining({ qty: -3, kind: "reversal", refId: "a" })]);
    expect(validateMovementBatch([...base, adj], batch)).toEqual([]);
    expect(bal([...base, adj, ...stamp(batch)])).toEqual(bal(base));
  });

  it("a negative adjustment: reversal is positive and never refused for stock", () => {
    const base = [mv({ id: "o", kind: "opening", qty: 5 })];
    const adj = mv({ id: "a", qty: -5 });
    const batch = legsOf(adj, [...base, adj]);
    expect(batch[0].qty).toBe(5);
    expect(validateMovementBatch([...base, adj], batch)).toEqual([]);
    expect(bal([...base, adj, ...stamp(batch)])).toEqual(bal(base));
  });

  it("an opening balance: reversed to zero, refused once some of it was sold", () => {
    const op = mv({ id: "o", kind: "opening", qty: 4 });
    expect(validateMovementBatch([op], legsOf(op, [op]))).toEqual([]);
    expect(bal([op, ...stamp(legsOf(op, [op]))])).toEqual([]);
    const sold = [op, mv({ id: "s", kind: "sale", qty: -1 })];
    expect(validateMovementBatch(sold, legsOf(op, sold)).join(" ")).toMatch(/Not enough stock.*would leave -1/);
  });

  it("a bin-move pair whose stock has since moved on is refused (negative in the target bin)", () => {
    const op = mv({ id: "o", kind: "opening", qty: 2 });
    const a = mv({ id: "a", kind: "bin-move", refId: "p", qty: -2 });
    const b = mv({ id: "b", kind: "bin-move", refId: "p", qty: 2, binId: "B" });
    const sold = mv({ id: "s", kind: "sale", qty: -2, binId: "B" });
    const ledger = [op, a, b, sold];
    expect(validateMovementBatch(ledger, legsOf(a, ledger)).join(" ")).toMatch(/bin B.*would leave -2/);
  });

  it("a bin-move pair reversed while still in place restores bin balances and keeps bins and lots on each leg", () => {
    const op = mv({ id: "o", kind: "opening", qty: 2, lotId: "L1" });
    const a = mv({ id: "a", kind: "bin-move", refId: "p", qty: -2, lotId: "L1" });
    const b = mv({ id: "b", kind: "bin-move", refId: "p", qty: 2, binId: "B", lotId: "L1" });
    const ledger = [op, a, b];
    const batch = legsOf(b, ledger);
    expect(validateMovementBatch(ledger, batch)).toEqual([]);
    expect(batch.find((x) => x.refId === "b")).toMatchObject({ binId: "B", lotId: "L1", qty: -2 });
    expect(batch.find((x) => x.refId === "a")).toMatchObject({ lotId: "L1", qty: 2 });
    expect(batch.find((x) => x.refId === "a")).not.toHaveProperty("binId");
    expect(bal([...ledger, ...stamp(batch)])).toEqual(bal([op]));
  });

  it("a single-leg bin-move (no refId) reverses that leg alone", () => {
    const op = mv({ id: "o", kind: "opening", qty: 2, binId: "A" });
    const a = mv({ id: "a", kind: "bin-move", qty: -2, binId: "A" });
    const batch = legsOf(a, [op, a]);
    expect(batch).toHaveLength(1);
    expect(batch[0]).toMatchObject({ refId: "a", qty: 2, binId: "A" });
    expect(validateMovementBatch([op, a], batch)).toEqual([]);
  });

  it("reversing again is refused as already reversed, for the movement and for the other leg of a pair", () => {
    const op = mv({ id: "o", kind: "opening", qty: 5 });
    const adj = mv({ id: "a", qty: 3 });
    const once = [op, adj, ...stamp(legsOf(adj, [op, adj]))];
    expect(validateMovementBatch(once, legsOf(adj, once)).join(" ")).toMatch(/already reversed: a/);
    const l1 = mv({ id: "l1", kind: "bin-move", refId: "p", qty: -2 });
    const l2 = mv({ id: "l2", kind: "bin-move", refId: "p", qty: 2, binId: "B" });
    const pair = [op, l1, l2, ...stamp(legsOf(l1, [op, l1, l2]))];
    expect(validateMovementBatch(pair, legsOf(l2, pair)).join(" ")).toMatch(/already reversed/);
  });

  it("no undefined or NaN in a reversal of a movement without bin, lot or refType", () => {
    const r = reverse(mv({ id: "a", qty: 1.5 }), "Tester", "why", AT);
    expect(JSON.stringify(r)).not.toMatch(/undefined|NaN|null/);
    expect(Object.values(r)).not.toContain(undefined);
  });
});
