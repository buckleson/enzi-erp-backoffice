import { describe, expect, it } from "vitest";
import type { Style } from "../product/style";
import { similarInStock } from "./similar";

const style = (code: string, o: Partial<Style> = {}): Style => ({
  id: `sty-${code}`, createdAt: "", updatedAt: "", code, name: code, category: "tops", gender: "men", season: "aw26",
  colours: [{ code: "ember", name: "Ember", swatch: "ember" }], sizes: ["M"], mrp: 1000, cost: 400, hsn: "6109", status: "active", ...o,
});
const stock = (skuId: string, qty: number, locationId = "web") => ({ skuId, locationId, state: "ready" as const, ownerId: "o", qty });
const run = (styles: Style[], ledger: ReturnType<typeof stock>[], skuId = "sku-a-ember-m", opts = {}) =>
  similarInStock(skuId, styles, ledger, "web", { ownerId: "o", ...opts }).map((i) => i.sku.id);

describe("similarInStock", () => {
  const a = style("a");
  it("matches category, gender and size, never the same sku", () => {
    const styles = [a, style("b"), style("c", { category: "bottoms" }), style("d", { gender: "women" }), style("e", { sizes: ["L"] })];
    const ledger = ["a", "b", "c", "d", "e"].map((c) => stock(`sku-${c}-ember-${c === "e" ? "l" : "m"}`, 10));
    expect(run(styles, ledger)).toEqual(["sku-b-ember-m"]);
  });
  it("offers another colour of the same style", () => {
    const two = style("a", { colours: [{ code: "ember", name: "Ember", swatch: "x" }, { code: "sand", name: "Sand", swatch: "y" }] });
    expect(run([two], [stock("sku-a-sand-m", 5)])).toEqual(["sku-a-sand-m"]);
  });
  it("needs sellable stock: online keeps 2 back, other places and reserved stock do not count", () => {
    const styles = [a, style("b"), style("c"), style("d")];
    const ledger = [stock("sku-b-ember-m", 2), stock("sku-c-ember-m", 3), stock("sku-d-ember-m", 9, "shop")];
    expect(run(styles, ledger)).toEqual(["sku-c-ember-m"]);
    expect(run(styles, ledger, "sku-a-ember-m", { channel: "store" })).toEqual(["sku-b-ember-m", "sku-c-ember-m"]);
  });
  it("ranks by nearest MRP, ties by style name, and caps at 3", () => {
    const styles = [a, style("far", { mrp: 3000 }), style("zed", { mrp: 1100 }), style("amy", { mrp: 900 }), style("mid", { mrp: 1200 }), style("near", { mrp: 1010 })];
    const ledger = styles.map((s) => stock(`sku-${s.code}-ember-m`, 10));
    expect(run(styles, ledger)).toEqual(["sku-near-ember-m", "sku-amy-ember-m", "sku-zed-ember-m"]);
  });
  it("skips discontinued styles and ones before launch for this customer", () => {
    const styles = [a, style("old", { status: "discontinued" }), style("soon", { launchOn: "2026-12-20" })];
    const ledger = styles.map((s) => stock(`sku-${s.code}-ember-m`, 10));
    expect(run(styles, ledger, "sku-a-ember-m", { today: "2026-12-12" })).toEqual([]);
    expect(run(styles, ledger, "sku-a-ember-m", { today: "2026-12-18", member: true })).toEqual(["sku-soon-ember-m"]);
    expect(run(styles, ledger, "sku-a-ember-m", { today: "2026-12-18", member: false })).toEqual([]);
  });
  it("returns nothing for an unknown or malformed sku", () => {
    expect(run([a], [stock("sku-a-ember-m", 9)], "nonsense")).toEqual([]);
    expect(run([a], [], "sku-zzz-ember-m")).toEqual([]);
  });
});
