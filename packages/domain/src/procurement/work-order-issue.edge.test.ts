// S5.4 edges: issueMovements() - the ledger side of handing materials to a job worker (from the diff and the AC only).
import { describe, expect, it } from "vitest";
import { balances, consumptionOut, MovementSchema, validateMovementBatch, type Movement, type NewMovement } from "../stock/ledger";
import { issueMovements } from "./work-order";

const AT = "2026-12-11T10:00:00.000Z";
const PO = { id: "wo1", companyId: "co-in" };
const STORE = "loc-store";
const FACT = "loc-fact";
let seq = 0;
const stamp = (batch: NewMovement[]): Movement[] => batch.map((m) => ({ ...m, id: `m${seq++}`, createdAt: "t", updatedAt: "t" }));
const ready = (skuId: string, locationId: string, qty: number, ownerId = "co-in"): Movement =>
  stamp([{ at: AT, skuId, locationId, state: "ready", ownerId, qty, kind: "receipt", refType: "receipt", refId: "rcp-1", by: "x" }])[0]!;
const issue = (lines: { materialId: string; qty: number }[], from = STORE, to: string | undefined = FACT) => issueMovements(PO, lines, from, to, "Rajesh", AT);

describe("edge: shape of the batch", () => {
  it("every leg carries the order's company, work-order ref, by and at; both legs are ready (never on-the-way)", () => {
    const out = issue([{ materialId: "mat-fab", qty: 4 }]);
    for (const m of out) expect(m).toMatchObject({ ownerId: "co-in", refType: "work-order", refId: "wo1", by: "Rajesh", at: AT, state: "ready", skuId: "mat-fab" });
    expect(out.some((m) => m.state === "on-the-way")).toBe(false);
  });

  it("the owner follows the order's company", () => {
    expect(issueMovements({ id: "wo2", companyId: "co-sg" }, [{ materialId: "mat-fab", qty: 1 }], STORE, FACT, "x", AT).every((m) => m.ownerId === "co-sg" && m.refId === "wo2")).toBe(true);
  });

  it("several lines give one out/in pair each, in order, and net to zero per material", () => {
    const out = issue([
      { materialId: "mat-fab", qty: 12.5 },
      { materialId: "mat-zip", qty: 40 },
    ]);
    expect(out.map((m) => [m.kind, m.skuId, m.locationId, m.qty])).toEqual([
      ["transfer-out", "mat-fab", STORE, -12.5],
      ["transfer-in", "mat-fab", FACT, 12.5],
      ["transfer-out", "mat-zip", STORE, -40],
      ["transfer-in", "mat-zip", FACT, 40],
    ]);
    for (const id of ["mat-fab", "mat-zip"]) expect(out.filter((m) => m.skuId === id).reduce((s, m) => s + m.qty, 0)).toBe(0);
  });

  it("fractional metres and the smallest 3-decimal amount are accepted, and every leg fits the stored schema", () => {
    const out = issue([
      { materialId: "mat-fab", qty: 0.001 },
      { materialId: "mat-fab", qty: 12.345 },
    ]);
    expect(out.map((m) => m.qty)).toEqual([-0.001, 0.001, -12.345, 12.345]);
    for (const m of stamp(out)) expect(MovementSchema.safeParse(m).success).toBe(true);
  });

  it("never builds a leg the stored schema would refuse (more than 3 decimals)", () => {
    let out: NewMovement[] = [];
    try {
      out = issue([{ materialId: "mat-fab", qty: 1.2345 }]);
    } catch {
      return; // refusing is fine too
    }
    for (const m of stamp(out)) expect(MovementSchema.safeParse(m).success, String(m.qty)).toBe(true);
  });
});

describe("edge: refusals", () => {
  it("an empty-string factory place counts as missing", () => {
    expect(() => issueMovements(PO, [{ materialId: "mat-fab", qty: 1 }], STORE, "", "x", AT)).toThrow(/no stock place/);
  });

  it("the missing factory place is reported even when the quantity is also bad", () => {
    expect(() => issueMovements(PO, [{ materialId: "mat-fab", qty: 0 }], STORE, undefined, "x", AT)).toThrow(/no stock place/);
  });

  it("no lines at all is refused", () => {
    expect(() => issue([])).toThrow(/quantity/);
  });

  it("one bad line refuses the whole batch (boundary just below zero, NaN, infinity)", () => {
    for (const qty of [-0.001, Number.NaN])
      expect(() => issue([{ materialId: "mat-fab", qty: 5 }, { materialId: "mat-zip", qty }]), String(qty)).toThrow(/quantity/);
    expect(() => issue([{ materialId: "mat-fab", qty: Number.POSITIVE_INFINITY }])).toThrow();
  });

  it("an empty from place is refused rather than written", () => {
    expect(() => issue([{ materialId: "mat-fab", qty: 1 }], "")).toThrow();
  });
});

describe("edge: issue validated against the ledger (out and in in the same batch)", () => {
  it("issuing exactly the ready stock passes; 0.001 more is refused at the from place", () => {
    const l = [ready("mat-fab", STORE, 10)];
    expect(validateMovementBatch(l, issue([{ materialId: "mat-fab", qty: 10 }]))).toEqual([]);
    const problems = validateMovementBatch(l, issue([{ materialId: "mat-fab", qty: 10.001 }]));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/mat-fab at loc-store/);
  });

  it("two lines of the same material are summed against the stock", () => {
    const l = [ready("mat-fab", STORE, 10)];
    expect(validateMovementBatch(l, issue([{ materialId: "mat-fab", qty: 6 }, { materialId: "mat-fab", qty: 4 }]))).toEqual([]);
    expect(validateMovementBatch(l, issue([{ materialId: "mat-fab", qty: 6 }, { materialId: "mat-fab", qty: 5 }]))).toHaveLength(1);
  });

  it("stock already at the factory, of another company, or of another material does not cover the issue", () => {
    for (const have of [ready("mat-fab", FACT, 50), ready("mat-fab", STORE, 50, "co-sg"), ready("mat-zip", STORE, 50)])
      expect(validateMovementBatch([have], issue([{ materialId: "mat-fab", qty: 1 }])), `${have.skuId}@${have.locationId}/${have.ownerId}`).toHaveLength(1);
  });

  it("one short material refuses the batch, and the message names only that material", () => {
    const l = [ready("mat-fab", STORE, 10), ready("mat-zip", STORE, 1)];
    const problems = validateMovementBatch(l, issue([{ materialId: "mat-fab", qty: 5 }, { materialId: "mat-zip", qty: 2 }]));
    expect(problems).toHaveLength(1);
    expect(problems[0]).toMatch(/mat-zip/);
  });

  it("after the issue the factory holds the material ready and can consume it, but not more", () => {
    const l = [ready("mat-fab", STORE, 10), ...stamp(issue([{ materialId: "mat-fab", qty: 7.5 }]))];
    expect(balances(l).map((r) => [r.locationId, r.state, r.qty]).sort()).toEqual([
      [FACT, "ready", 7.5],
      [STORE, "ready", 2.5],
    ]);
    const use = (qty: number) => consumptionOut({ skuId: "mat-fab", locationId: FACT, ownerId: "co-in", at: AT, by: "x", refId: "prod-1", qty });
    expect(validateMovementBatch(l, [use(7.5)])).toEqual([]);
    expect(validateMovementBatch(l, [use(7.501)])).toHaveLength(1);
  });
});
