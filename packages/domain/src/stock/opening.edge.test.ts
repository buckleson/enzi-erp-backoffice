// S-G.16 edges: openingProposal (opening stock for a new store).
import { describe, expect, it } from "vitest";
import { OPENING_NOTE, openOpeningTransfer, openingProposal } from "./opening";

const s = (skuId: string, units: number, locationId = "loc-store-bandra") => ({ skuId, locationId, units });
const M = "sku-pace-tee-ember-m";
const L = "sku-pace-tee-ember-l";
const XL = "sku-pace-tee-ember-xl";
const SKY_M = "sku-pace-tee-sky-m";
const qtyOf = (out: { skuId: string; qty: number }[], id: string) => out.find((r) => r.skuId === id)?.qty;

describe("openingProposal pct boundaries", () => {
  it("pct 1 rounds any sale up to one piece", () => {
    expect(openingProposal([s(M, 1)], 1)).toEqual([{ skuId: M, qty: 1 }]);
    expect(openingProposal([s(M, 100)], 1)).toEqual([{ skuId: M, qty: 1 }]);
    expect(openingProposal([s(M, 101)], 1)).toEqual([{ skuId: M, qty: 2 }]);
  });
  it("pct 100 keeps units as they are", () => {
    expect(openingProposal([s(M, 7)], 100)).toEqual([{ skuId: M, qty: 7 }]);
  });
  it("pct 500 multiplies by five", () => {
    expect(openingProposal([s(M, 7)], 500)).toEqual([{ skuId: M, qty: 35 }]);
  });
  it("pct 501 is not range-checked in the domain (the screen checks it)", () => {
    expect(openingProposal([s(M, 100)], 501)).toEqual([{ skuId: M, qty: 501 }]);
  });
  it("pct 0 follows the formula: sold sizes get 0, unsold sizes still get 1", () => {
    const out = openingProposal([s(M, 5), s(L, 0)], 0);
    expect(qtyOf(out, M)).toBe(0);
    expect(qtyOf(out, L)).toBe(1);
  });
  it("pct 33.3 rounds up", () => {
    expect(openingProposal([s(M, 3)], 33.3)).toEqual([{ skuId: M, qty: 1 }]);
    expect(openingProposal([s(M, 10)], 33.3)).toEqual([{ skuId: M, qty: 4 }]);
    expect(openingProposal([s(M, 1000)], 33.3)).toEqual([{ skuId: M, qty: 333 }]);
  });
  it("an exact product is not bumped up by float error", () => {
    for (const [units, pct, want] of [[10, 110, 11], [3, 300, 9], [7, 70, 5], [20, 35, 7], [100, 7, 7]] as const) {
      expect(qtyOf(openingProposal([s(M, units)], pct), M)).toBe(want);
    }
  });
  it("always gives whole pieces", () => {
    for (const pct of [1, 7, 33.3, 99, 150, 499]) {
      for (const r of openingProposal([s(M, 3), s(L, 11), s(XL, 0)], pct)) expect(Number.isInteger(r.qty)).toBe(true);
    }
  });
});

describe("openingProposal sales rows", () => {
  it("net-negative units give one piece", () => {
    expect(openingProposal([s(M, -5)], 300)).toEqual([{ skuId: M, qty: 1 }]);
  });
  it("zero units give one piece", () => {
    expect(openingProposal([s(M, 0)], 500)).toEqual([{ skuId: M, qty: 1 }]);
  });
  it("two rows of one SKU are netted before rounding (5 sold, 3 returned -> 2)", () => {
    expect(openingProposal([s(M, 5), s(M, -3)], 100)).toEqual([{ skuId: M, qty: 2 }]);
  });
  it("two rows of one SKU that net negative give one piece", () => {
    expect(openingProposal([s(M, 2), s(M, -6)], 100)).toEqual([{ skuId: M, qty: 1 }]);
  });
  it("a style with sizes partly sold: sold sizes scale, the rest of the colour get 1, other colours get nothing", () => {
    const out = openingProposal([s(M, 4)], 150, [M, L, XL, SKY_M]);
    expect(out).toEqual([
      { skuId: L, qty: 1 },
      { skuId: M, qty: 6 },
      { skuId: XL, qty: 1 },
    ]);
  });
  it("a style-colour with only a net-negative row still pulls in its other sizes", () => {
    const out = openingProposal([s(M, -1)], 100, [M, L]);
    expect(out).toEqual([
      { skuId: L, qty: 1 },
      { skuId: M, qty: 1 },
    ]);
  });
  it("sizes missing from skuIds are not added", () => {
    const out = openingProposal([s(M, 4)], 100, [M]);
    expect(out).toEqual([{ skuId: M, qty: 4 }]);
  });
  it("a sold SKU missing from skuIds is still proposed", () => {
    expect(openingProposal([s(M, 4)], 100, [L])).toEqual([
      { skuId: L, qty: 1 },
      { skuId: M, qty: 4 },
    ]);
  });
  it("skuIds without any sales row add nothing", () => {
    expect(openingProposal([], 100, [M, L, XL])).toEqual([]);
  });
  it("duplicate skuIds do not duplicate lines and do not overwrite a sold size", () => {
    const out = openingProposal([s(M, 4)], 100, [L, L, M, M]);
    expect(out).toEqual([
      { skuId: L, qty: 1 },
      { skuId: M, qty: 4 },
    ]);
  });
  it("an unparseable skuId in skuIds is ignored; one in sales is still proposed", () => {
    expect(openingProposal([s(M, 2)], 100, ["not-a-sku", "sku-pace-tee-ember-zz"])).toEqual([{ skuId: M, qty: 2 }]);
    expect(openingProposal([s("odd-id", 2)], 100, ["odd-id-2"])).toEqual([{ skuId: "odd-id", qty: 2 }]);
  });
  it("an empty sales list gives an empty proposal", () => {
    expect(openingProposal([], 100)).toEqual([]);
    expect(openingProposal([], 500, [])).toEqual([]);
  });
  it("output is sorted by skuId and has one line per SKU", () => {
    const out = openingProposal([s(XL, 1), s(M, 1), s(L, 1), s(M, 1)], 100);
    expect(out.map((r) => r.skuId)).toEqual([L, M, XL]);
  });
});

describe("openingProposal purity", () => {
  it("accepts frozen inputs and does not change them", () => {
    const rows = Object.freeze([Object.freeze(s(M, 4)), Object.freeze(s(L, -2))]);
    const ids = Object.freeze([M, L, XL]);
    const before = JSON.stringify([rows, ids]);
    expect(() => openingProposal(rows, 120, ids)).not.toThrow();
    expect(JSON.stringify([rows, ids])).toBe(before);
  });
  it("gives the same answer twice and fresh objects each time", () => {
    const rows = [s(M, 4), s(L, 0)];
    const a = openingProposal(rows, 120, [M, L, XL]);
    const b = openingProposal(rows, 120, [M, L, XL]);
    expect(a).toEqual(b);
    expect(a).not.toBe(b);
    a[0].qty = 999;
    expect(openingProposal(rows, 120, [M, L, XL])).toEqual(b);
  });
});

describe("OPENING_NOTE", () => {
  it("is the plain sentence the history carries", () => {
    expect(OPENING_NOTE).toBe("Opening stock");
  });
});

describe("openOpeningTransfer", () => {
  const note = { text: "Note: Opening stock." };
  const t = (status: string, toLocationId = "loc-new", history = [note]) => ({ toLocationId, status, history }) as never as { toLocationId: string; status: "requested"; history: { text: string }[] };
  it.each(["requested", "picked", "dispatched"])("finds a %s opening transfer", (status) => {
    const x = t(status);
    expect(openOpeningTransfer([x] as never, "loc-new")).toBe(x);
  });
  it.each(["received", "received-short", "closed", "cancelled"])("ignores a %s one", (status) => {
    expect(openOpeningTransfer([t(status)] as never, "loc-new")).toBeUndefined();
  });
  it("ignores another store, a transfer without the note, a near-miss note, and an empty list", () => {
    expect(openOpeningTransfer([t("requested", "loc-other")] as never, "loc-new")).toBeUndefined();
    expect(openOpeningTransfer([t("requested", "loc-new", [{ text: "Sujith asked for TR-000009." }])] as never, "loc-new")).toBeUndefined();
    expect(openOpeningTransfer([t("requested", "loc-new", [{ text: "Note: Opening stock" }])] as never, "loc-new")).toBeUndefined();
    expect(openOpeningTransfer([], "loc-new")).toBeUndefined();
  });
  it("works on frozen input", () => {
    const list = Object.freeze([Object.freeze(t("picked"))]);
    expect(openOpeningTransfer(list as never, "loc-new")).toBe(list[0]);
  });
});
