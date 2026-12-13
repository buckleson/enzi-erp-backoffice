// S5.4 edges: the `consumption` movement kind and consumptionOut() (from the diff and the AC only).
import { describe, expect, it } from "vitest";
import { balances, consumptionOut, MOVEMENT_KINDS, MovementSchema, reverse, validateMovementBatch, type Movement, type NewMovement } from "./ledger";

const AT = "2026-12-11T10:00:00.000Z";
const common = { skuId: "mat-fab", locationId: "loc-fact", ownerId: "co-in", at: AT, by: "x", refId: "prod-1" };
let seq = 0;
const stamp = (batch: NewMovement[]): Movement[] => batch.map((m) => ({ ...m, id: `m${seq++}`, createdAt: "t", updatedAt: "t" }));
const have = (qty: number, over: Partial<NewMovement> = {}): Movement[] =>
  stamp([{ at: AT, skuId: "mat-fab", locationId: "loc-fact", state: "ready", ownerId: "co-in", qty, kind: "receipt", refType: "receipt", refId: "rcp-1", by: "x", ...over }]);

describe("edge: the consumption kind", () => {
  it("is a movement kind, once, and the stored schema accepts it", () => {
    expect(MOVEMENT_KINDS.filter((k) => k === "consumption")).toHaveLength(1);
    expect(new Set(MOVEMENT_KINDS).size).toBe(MOVEMENT_KINDS.length);
    const [m] = stamp([consumptionOut({ ...common, qty: 2 })]);
    expect(MovementSchema.safeParse(m).success).toBe(true);
  });
});

describe("edge: consumptionOut", () => {
  it("always tags production-order, even when the caller passes another refType", () => {
    const m = consumptionOut({ ...common, refType: "receipt", qty: 1 });
    expect(m.refType).toBe("production-order");
    expect(m.refId).toBe("prod-1");
  });

  it("keeps place, owner, bin and lot; state is ready", () => {
    const m = consumptionOut({ ...common, binId: "b1", lotId: "lot-9", qty: 1 });
    expect(m).toMatchObject({ kind: "consumption", state: "ready", skuId: "mat-fab", locationId: "loc-fact", ownerId: "co-in", binId: "b1", lotId: "lot-9", qty: -1 });
  });

  it("takes fractional metres and the smallest 3-decimal amount", () => {
    expect(consumptionOut({ ...common, qty: 12.5 }).qty).toBe(-12.5);
    expect(consumptionOut({ ...common, qty: 0.001 }).qty).toBe(-0.001);
  });

  it("refuses zero, below zero, NaN and infinity", () => {
    for (const qty of [0, -0, -0.001, -3, Number.NaN, Number.POSITIVE_INFINITY, Number.NEGATIVE_INFINITY])
      expect(() => consumptionOut({ ...common, qty }), String(qty)).toThrow(/above zero/);
  });

  it("never builds a movement the stored schema would refuse (more than 3 decimals)", () => {
    let m: NewMovement | undefined;
    try {
      m = consumptionOut({ ...common, qty: 1.2345 });
    } catch {
      return; // refusing is fine too
    }
    expect(MovementSchema.safeParse(stamp([m])[0]).success).toBe(true);
  });
});

describe("edge: consumption against the ledger guard", () => {
  it("using exactly the ready stock is fine; 0.001 more is refused", () => {
    expect(validateMovementBatch(have(7.25), [consumptionOut({ ...common, qty: 7.25 })])).toEqual([]);
    expect(validateMovementBatch(have(7.25), [consumptionOut({ ...common, qty: 7.251 })])).toHaveLength(1);
  });

  it("is not exempt: with no stock at all it is refused", () => {
    expect(validateMovementBatch([], [consumptionOut({ ...common, qty: 1 })])[0]).toMatch(/Not enough stock: mat-fab at loc-fact/);
  });

  it("stock of another owner, another place or not ready does not cover it", () => {
    for (const over of [{ ownerId: "co-sg" }, { locationId: "loc-store" }, { state: "awaiting-inspection" as const }])
      expect(validateMovementBatch(have(10, over), [consumptionOut({ ...common, qty: 1 })]), JSON.stringify(over)).toHaveLength(1);
  });

  it("two consumptions in one batch are summed against the stock", () => {
    const l = have(5);
    expect(validateMovementBatch(l, [consumptionOut({ ...common, qty: 2.5 }), consumptionOut({ ...common, qty: 2.5 })])).toEqual([]);
    expect(validateMovementBatch(l, [consumptionOut({ ...common, qty: 2.5 }), consumptionOut({ ...common, qty: 2.501 })])).toHaveLength(1);
  });

  it("floating-point residue does not trip the guard (0.1 + 0.2 metres)", () => {
    const l = [...have(0.1), ...have(0.2)];
    expect(validateMovementBatch(l, [consumptionOut({ ...common, qty: 0.3 })])).toEqual([]);
  });

  it("balances net the receipt and the consumption; a reversal puts the material back", () => {
    const used = stamp([consumptionOut({ ...common, qty: 3.25 })]);
    const l = [...have(10.5), ...used];
    expect(balances(l).map((r) => [r.skuId, r.state, r.qty])).toEqual([["mat-fab", "ready", 7.25]]);
    const back = reverse(used[0]!, "x", "wrong order", AT);
    expect(back.qty).toBe(3.25);
    expect(balances([...l, ...stamp([back])])[0]!.qty).toBe(10.5);
  });
});
