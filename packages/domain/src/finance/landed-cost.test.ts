import { describe, expect, it } from "vitest";

import { allocate, existingFor, editRefusal, LandedCostSchema, newLandedCostRefusal, postLandedCostRecord, type LandedCharge, type LandedCost, type ReceiptLine } from "./landed-cost";

const ctx = { user: { id: "u1", name: "Asha", role: "founder" as const }, at: "2026-12-14T10:00:00Z" };
const ch = (kind: LandedCharge["kind"], amount: number, currency = "INR", payerCompanyId = "co-in"): LandedCharge => ({ kind, amount, currency, payerCompanyId });
const lines: ReceiptLine[] = [
  { lineId: "a", valueMinor: 100000, weightKg: 10, skus: [{ skuId: "s1", qty: 1 }, { skuId: "s2", qty: 2 }] },
  { lineId: "b", valueMinor: 300000, weightKg: 30, skus: [{ skuId: "s3", qty: 5 }] },
];
const lc = (over: Partial<LandedCost> = {}): LandedCost => ({
  id: "1", createdAt: "", updatedAt: "", number: "LC-0001", receiptId: "r1", charges: [ch("freight", 1000)], lineWeights: { a: 10 }, status: "draft", history: [], ...over,
});
const amt = (shares: { kind: string; amount: number }[], kind: string) => shares.find((s) => s.kind === kind)?.amount;

describe("allocate", () => {
  it("freight by weight, duty by value, exact", () => {
    const r = allocate(lines, [ch("freight", 1000001), ch("duty", 400000), ch("insurance", 400)]);
    if (!r.ok) throw new Error(r.error);
    const [a, b] = r.patch.lines;
    expect(amt(a!.shares, "freight")! + amt(b!.shares, "freight")!).toBe(1000001);
    expect(amt(a!.shares, "insurance")).toBe(100);
    expect(amt(a!.shares, "duty")).toBe(100000);
    expect(amt(b!.shares, "duty")).toBe(300000);
  });
  it("splits a line's share over its SKUs by quantity, exactly", () => {
    const r = allocate(lines, [ch("insurance", 1001)]);
    if (!r.ok) throw new Error(r.error);
    const a = r.patch.lines[0]!;
    expect(a.skus.reduce((n, s) => n + s.shares[0]!.amount, 0)).toBe(a.shares[0]!.amount);
  });
  it("keeps currencies apart and never converts", () => {
    const r = allocate(lines, [ch("duty", 1000), ch("duty", 500, "USD")]);
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.lines[0]!.shares.map((s) => s.currency).sort()).toEqual(["INR", "USD"]);
  });
  it("keeps import IGST out of cost and totals it by payer", () => {
    const r = allocate(lines, [ch("import-igst", 100), ch("import-igst", 50), ch("import-igst", 7, "INR", "co-sg")]);
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.lines[0]!.shares).toEqual([]);
    expect(r.patch.igst).toEqual([
      { payerCompanyId: "co-in", currency: "INR", amount: 150 },
      { payerCompanyId: "co-sg", currency: "INR", amount: 7 },
    ]);
  });
  it("refuses freight with no weights", () => {
    const r = allocate(lines.map((l) => ({ ...l, weightKg: 0 })), [ch("freight", 100)]);
    expect(r).toEqual({ ok: false, error: "Enter the weight of each line." });
    expect(allocate(lines.map(({ weightKg: _w, ...l }) => l), [ch("freight", 100)]).ok).toBe(false);
    expect(allocate(lines.map((l) => ({ ...l, weightKg: 0 })), [ch("insurance", 100)])).toEqual({ ok: false, error: "Enter the weight of each line." });
  });
  it("refuses a charge of zero or less and a line with no SKUs", () => {
    expect(allocate(lines, [ch("duty", 0)]).ok).toBe(false);
    expect(allocate(lines, [ch("duty", -5)]).ok).toBe(false);
    expect(allocate([{ ...lines[0]!, skus: [] }], [ch("duty", 5)]).ok).toBe(false);
  });
});

describe("guards", () => {
  it("one landed cost per receipt", () => {
    expect(existingFor([lc()], "r1")?.number).toBe("LC-0001");
    expect(newLandedCostRefusal([lc()], "r1")).toContain("LC-0001");
    expect(newLandedCostRefusal([lc()], "r2")).toBeUndefined();
  });
  it("posts a draft once and then locks it", () => {
    const r = postLandedCostRecord(lc(), [lc()], ctx);
    expect(r.ok && r.patch.status).toBe("posted");
    expect(editRefusal(lc({ status: "posted" }))).toContain("cannot be edited");
    expect(postLandedCostRecord(lc({ status: "posted" }), [], ctx).ok).toBe(false);
  });
  it("refuses a user who cannot post money", () => {
    const r = postLandedCostRecord(lc(), [lc()], { ...ctx, user: { id: "u2", name: "Raj", role: "viewer" as never } });
    expect(r.ok).toBe(false);
  });
  it("refuses a second landed cost for a receipt and an empty one", () => {
    expect(postLandedCostRecord(lc(), [lc(), lc({ id: "2", number: "LC-0002" })], ctx).ok).toBe(false);
    expect(postLandedCostRecord(lc({ charges: [] }), [], ctx).ok).toBe(false);
  });
  it("schema needs kind and payer", () => {
    expect(LandedCostSchema.safeParse(lc()).success).toBe(true);
    expect(LandedCostSchema.safeParse(lc({ charges: [{ ...ch("duty", 1), payerCompanyId: "" }] })).success).toBe(false);
    expect(LandedCostSchema.safeParse(lc({ charges: [{ ...ch("duty", 1), kind: undefined as never }] })).success).toBe(false);
  });
});
