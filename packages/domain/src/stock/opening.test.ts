import { describe, expect, it } from "vitest";
import { openOpeningTransfer, openingProposal } from "./opening";

const s = (skuId: string, units: number) => ({ skuId, locationId: "loc-store-a", units });

describe("openingProposal", () => {
  it("rounds sales x pct up to whole pieces", () => {
    expect(openingProposal([s("sku-pace-tee-ember-m", 5)], 100)).toEqual([{ skuId: "sku-pace-tee-ember-m", qty: 5 }]);
    expect(openingProposal([s("sku-pace-tee-ember-m", 5)], 50)).toEqual([{ skuId: "sku-pace-tee-ember-m", qty: 3 }]);
    expect(openingProposal([s("sku-pace-tee-ember-m", 3)], 250)).toEqual([{ skuId: "sku-pace-tee-ember-m", qty: 8 }]);
  });
  it("gives sizes that sold 0 one piece, including sizes with no row", () => {
    const out = openingProposal([s("sku-pace-tee-ember-m", 4), s("sku-pace-tee-ember-l", 0)], 100, ["sku-pace-tee-ember-m", "sku-pace-tee-ember-l", "sku-pace-tee-ember-xl", "sku-pace-tee-sky-m"]);
    expect(out).toEqual([
      { skuId: "sku-pace-tee-ember-l", qty: 1 },
      { skuId: "sku-pace-tee-ember-m", qty: 4 },
      { skuId: "sku-pace-tee-ember-xl", qty: 1 },
    ]);
  });
  it("treats net returns as 0 sold and is empty without sales", () => {
    expect(openingProposal([s("sku-pace-tee-ember-m", -2)], 100)).toEqual([{ skuId: "sku-pace-tee-ember-m", qty: 1 }]);
    expect(openingProposal([], 100)).toEqual([]);
  });
  it("sums rows per SKU before clamping", () => {
    expect(openingProposal([s("sku-pace-tee-ember-m", 5), s("sku-pace-tee-ember-m", -3)], 100)).toEqual([{ skuId: "sku-pace-tee-ember-m", qty: 2 }]);
    expect(openingProposal([s("sku-pace-tee-ember-m", 2), s("sku-pace-tee-ember-m", -6)], 100)).toEqual([{ skuId: "sku-pace-tee-ember-m", qty: 1 }]);
  });
  it("finds an open opening transfer only", () => {
    const t = (status: string, text = "Note: Opening stock.") => ({ toLocationId: "x", status, history: [{ at: "", by: "", text }] }) as never;
    expect(openOpeningTransfer([t("requested")], "x")).toBeDefined();
    expect(openOpeningTransfer([t("received")], "x")).toBeUndefined();
    expect(openOpeningTransfer([t("requested", "other")], "x")).toBeUndefined();
    expect(openOpeningTransfer([t("requested")], "y")).toBeUndefined();
  });
});
