import { describe, expect, it } from "vitest";
import type { Style } from "../product/style";
import { sellable } from "../stock/ledger";
import { SIMILAR_MAX, similarInStock } from "./similar";

const style = (code: string, o: Partial<Style> = {}): Style => ({
  id: `sty-${code}`, createdAt: "", updatedAt: "", code, name: code, category: "tops", gender: "men", season: "aw26",
  colours: [{ code: "ember", name: "Ember", swatch: "ember" }], sizes: ["M"], mrp: 1000, cost: 400, hsn: "6109", status: "active", ...o,
});
type Row = { skuId: string; locationId: string; state: "ready" | "reserved"; ownerId: string; qty: number };
const stock = (skuId: string, qty: number, o: Partial<Row> = {}): Row => ({ skuId, locationId: "web", state: "ready", ownerId: "o", qty, ...o });
const ids = (styles: readonly Style[], ledger: readonly Row[], opts: Parameters<typeof similarInStock>[4] = { ownerId: "o" }, skuId = "sku-a-ember-m") =>
  similarInStock(skuId, styles, ledger, "web", opts).map((i) => i.sku.id);
const A = style("a");
const sku = (code: string, colour = "ember", size = "m") => `sku-${code}-${colour}-${size}`;

describe("similarInStock - filters", () => {
  it("excludes a different category, gender or size; unisex is not the same gender as men", () => {
    const styles = [A, style("cat", { category: "layers" }), style("gen", { gender: "unisex" }), style("siz", { sizes: ["S", "L"] }), style("ok")];
    const ledger = [stock(sku("cat"), 9), stock(sku("gen"), 9), stock(sku("siz", "ember", "s"), 9), stock(sku("siz", "ember", "l"), 9), stock(sku("ok"), 9)];
    expect(ids(styles, ledger)).toEqual([sku("ok")]);
  });
  it("only the same size of a multi-size style is offered", () => {
    const multi = style("multi", { sizes: ["S", "M", "L"] });
    const ledger = ["s", "m", "l"].map((z) => stock(sku("multi", "ember", z), 9));
    expect(ids([A, multi], ledger)).toEqual([sku("multi")]);
  });
  it("records: a size label in another case or with spaces is not a SKU id, so nothing is offered", () => {
    const ledger = [stock(sku("b"), 9)];
    for (const bad of ["sku-a-ember-M", "SKU-A-EMBER-M", "sku-a-ember- m", " sku-a-ember-m", "sku-a-ember-m ", "", "sku-a-ember-xxxl"])
      expect(ids([A, style("b")], ledger, { ownerId: "o" }, bad)).toEqual([]);
  });
  it("never offers the same SKU, even when it has stock", () => {
    expect(ids([A], [stock(sku("a"), 99)])).toEqual([]);
  });
  it("skips a discontinued candidate; records: a discontinued sold-out style still finds active neighbours", () => {
    const styles = [A, style("old", { status: "discontinued" }), style("b")];
    const ledger = [stock(sku("old"), 9), stock(sku("b"), 9)];
    expect(ids(styles, ledger)).toEqual([sku("b")]);
    const gone = style("a", { status: "discontinued" });
    expect(ids([gone, style("b")], ledger)).toEqual([sku("b")]);
  });
  it("offers another colour of the same style first (MRP gap 0), ordered by sku id", () => {
    const three = style("a", { colours: ["ember", "sand", "bone"].map((c) => ({ code: c, name: c, swatch: c })) });
    const ledger = [stock(sku("a", "sand"), 5), stock(sku("a", "bone"), 5), stock(sku("b"), 5)];
    expect(ids([three, style("b", { mrp: 1000 })], ledger)).toEqual([sku("a", "bone"), sku("a", "sand"), sku("b")]);
  });
  it("online keeps 2 back: ready 2 is not offered, ready 3 is offered with sellable 1", () => {
    const styles = [A, style("two"), style("three")];
    const r = similarInStock(sku("a"), styles, [stock(sku("two"), 2), stock(sku("three"), 3)], "web", { ownerId: "o" });
    expect(r.map((i) => [i.sku.id, i.sellable])).toEqual([[sku("three"), 1]]);
  });
  it("store channel has no buffer: ready 1 offered, ready 0 not", () => {
    const styles = [A, style("one"), style("zero")];
    const ledger = [stock(sku("one"), 1), stock(sku("zero"), 4), stock(sku("zero"), -4)];
    expect(ids(styles, ledger, { channel: "store", ownerId: "o" })).toEqual([sku("one")]);
  });
  it("channel defaults to online", () => {
    const styles = [A, style("b")];
    expect(ids(styles, [stock(sku("b"), 2)], {})).toEqual([]);
    expect(ids(styles, [stock(sku("b"), 2)], { channel: "store" })).toEqual([sku("b")]);
  });
  it("stock reserved by other orders is not offered", () => {
    const styles = [A, style("b")];
    const ledger = [stock(sku("b"), 10), stock(sku("b"), -8), stock(sku("b"), 8, { state: "reserved" })];
    expect(ids(styles, ledger)).toEqual([]); // ready 2 after the reservation, online keeps 2 back
    expect(ids(styles, [stock(sku("b"), 9, { state: "reserved" })], { channel: "store", ownerId: "o" })).toEqual([]);
  });
  it("stock at another place does not count", () => {
    expect(ids([A, style("b")], [stock(sku("b"), 50, { locationId: "shop" })])).toEqual([]);
  });
  it("ownerId filter: another owner's stock is not offered; without ownerId all owners are summed (records)", () => {
    const styles = [A, style("b")];
    const ledger = [stock(sku("b"), 2, { ownerId: "o" }), stock(sku("b"), 2, { ownerId: "x" })];
    expect(ids(styles, ledger, { ownerId: "o" })).toEqual([]);
    expect(ids(styles, ledger, { ownerId: "x", channel: "store" })).toEqual([sku("b")]);
    const r = similarInStock(sku("a"), styles, ledger, "web", {});
    expect(r.map((i) => i.sellable)).toEqual([2]);
  });
  it("a negative balance never counts as stock", () => {
    expect(ids([A, style("b")], [stock(sku("b"), -5)], { channel: "store", ownerId: "o" })).toEqual([]);
  });
  it("the sellable on each item is exactly what sellable() says", () => {
    const styles = [A, style("b"), style("c")];
    const ledger = [stock(sku("b"), 7), stock(sku("c"), 4.5)];
    for (const i of similarInStock(sku("a"), styles, ledger, "web", { ownerId: "o" }))
      expect(i.sellable).toBe(sellable(ledger, i.sku.id, "web", { channel: "online", ownerId: "o" }));
  });
});

describe("similarInStock - ranking and limits", () => {
  const many = (n: number) => Array.from({ length: n }, (_, k) => style(`s${k}`, { mrp: 1000 + (k + 1) * 10 }));
  it("0, 1, exactly 3 and more than 3 candidates", () => {
    expect(ids([A], [])).toEqual([]);
    for (const n of [1, 3, 4, 10]) {
      const styles = [A, ...many(n)];
      const out = ids(styles, styles.map((s) => stock(sku(s.code), 9)));
      expect(out).toHaveLength(Math.min(n, SIMILAR_MAX));
      expect(out[0]).toBe(sku("s0"));
    }
    expect(SIMILAR_MAX).toBe(3);
  });
  it("nearest MRP wins regardless of direction; equal gaps above and below tie on name", () => {
    const styles = [A, style("zz-below", { mrp: 900 }), style("aa-above", { mrp: 1100 }), style("far", { mrp: 5000 }), style("near", { mrp: 999 })];
    expect(ids(styles, styles.map((s) => stock(sku(s.code), 9)))).toEqual([sku("near"), sku("aa-above"), sku("zz-below")]);
  });
  it("same MRP and same name fall back to sku id", () => {
    const styles = [A, style("q", { name: "Same" }), style("p", { name: "Same" }), style("r", { name: "Same" }), style("o", { name: "Zed" })];
    expect(ids(styles, styles.map((s) => stock(sku(s.code), 9)))).toEqual([sku("p"), sku("q"), sku("r")]);
  });
  it("ranks by the sold-out style's MRP, not member price", () => {
    const from = style("a", { mrp: 2000, memberPrice: 1000 });
    const styles = [from, style("low", { mrp: 1000 }), style("high", { mrp: 2100 })];
    expect(ids(styles, styles.map((s) => stock(sku(s.code), 9)))[0]).toBe(sku("high"));
  });
  it("not yet on sale: a guest is not offered it when today is passed, a member in early access is", () => {
    const styles = [A, style("soon", { launchOn: "2026-12-20" })];
    const ledger = [stock(sku("soon"), 9)];
    expect(ids(styles, ledger, { ownerId: "o", today: "2026-12-19" })).toEqual([]);
    expect(ids(styles, ledger, { ownerId: "o", today: "2026-12-19", member: false })).toEqual([]);
    expect(ids(styles, ledger, { ownerId: "o", today: "2026-12-20" })).toEqual([sku("soon")]); // launch day
    expect(ids(styles, ledger, { ownerId: "o", today: "2026-12-18", member: true })).toEqual([sku("soon")]); // launch - 2
    expect(ids(styles, ledger, { ownerId: "o", today: "2026-12-17", member: true })).toEqual([]); // launch - 3
  });
  it("records: without today the launch date is not checked, so a not-yet-launched style is offered", () => {
    const styles = [A, style("soon", { launchOn: "2099-01-01" })];
    expect(ids(styles, [stock(sku("soon"), 9)], { ownerId: "o", member: false })).toEqual([sku("soon")]);
  });
  it("an unknown or malformed skuId gives []", () => {
    const styles = [A, style("b")];
    const ledger = [stock(sku("b"), 9)];
    expect(ids(styles, ledger, { ownerId: "o" }, "sku-nobody-ember-m")).toEqual([]);
    expect(ids(styles, ledger, { ownerId: "o" }, "nonsense")).toEqual([]);
    expect(ids([], ledger, { ownerId: "o" })).toEqual([]);
  });
  it("records: a colour the sold-out style does not have still finds neighbours (only the style code is checked)", () => {
    expect(ids([A, style("b")], [stock(sku("b"), 9)], { ownerId: "o" }, sku("a", "nocolour"))).toEqual([sku("b")]);
  });
  it("is pure: frozen inputs are not mutated, and input order does not change the answer", () => {
    const styles = [A, style("b", { mrp: 1010 }), style("c", { mrp: 990 }), style("d", { mrp: 1010, name: "a-first" }), style("e", { mrp: 1500 })];
    const ledger = styles.map((s) => stock(sku(s.code), 9));
    const deep = <T,>(x: T): T => {
      if (x && typeof x === "object") {
        Object.values(x).forEach(deep);
        Object.freeze(x);
      }
      return x;
    };
    const fs = deep(structuredClone(styles));
    const fl = deep(structuredClone(ledger));
    const first = ids(fs, fl);
    expect(ids(fs, fl)).toEqual(first);
    expect(ids([...fs].reverse(), [...fl].reverse())).toEqual(first);
    expect(first).toEqual([sku("d"), sku("b"), sku("c")]);
    expect(fs).toEqual(styles);
  });
});
