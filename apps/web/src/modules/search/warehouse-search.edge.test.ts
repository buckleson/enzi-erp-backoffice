import { describe, expect, it } from "vitest";

import { PER_GROUP, searchAll, type SearchData, type SearchResult } from "./search";

/** Edge cases for S4.4.4: the box searches arrivals, transfer batches, manifests and bins. */

const mv = (skuId: string, qty: number, binId: string, locationId = "loc-w", state = "ready", n = 0) => ({
  id: `${skuId}-${binId}-${locationId}-${state}-${n}`,
  at: "2026-12-01T00:00:00.000Z",
  skuId,
  locationId,
  binId,
  state,
  ownerId: "co-in",
  qty,
  kind: "receipt",
});

/** One style, three colours, two sizes: sku ids look like "sku-tee-blk-m". */
const STYLES = [
  {
    id: "st1",
    name: "Tee",
    code: "TEE",
    season: "SS27",
    colours: [
      { code: "BLK", name: "Black" },
      { code: "WHT", name: "White" },
      { code: "RED", name: "Red" },
    ],
    sizes: ["M", "L"],
  },
];

const base = (): SearchData =>
  ({
    pos: [
      { id: "p1", number: "PO-IN-000212", supplierId: "s1", purpose: "", lines: [] },
      { id: "p2", number: "PO-IN-000300", supplierId: "s1", purpose: "", lines: [] },
    ],
    suppliers: [{ id: "s1", name: "Shree", country: "India", kind: "mill" }],
    materials: [],
    requisitions: [],
    rfqs: [],
    samples: [],
    styles: STYLES,
    arrivals: [
      { id: "a1", number: "ARR-000001", poId: "p1", carrier: "VRL Logistics", lrAwbNo: "VRL-77120" },
      { id: "a2", number: "ARR-000002", poId: "p2", carrier: "Blue Dart", lrAwbNo: "1234 5678 9012" },
    ],
    batches: [{ id: "tb1", number: "TB-000001", dispatchDay: "Tue", status: "open", transferIds: [] }],
    manifests: [
      { id: "m1", number: "MAN-0001", courier: "Delhivery", status: "open", shipmentIds: [] },
      { id: "m2", number: "MAN-0002", courier: "Blue Dart", status: "closed", shipmentIds: [], closedAt: "2026-12-02T00:00:00.000Z" },
    ],
    locations: [
      { id: "loc-w", name: "Bhiwandi warehouse", bins: [{ code: "A-02-03", zone: "A" }, { code: "A-02-04", zone: "A" }, { code: "B-01-01", zone: "B" }] },
      { id: "loc-s", name: "Bandra store", bins: [{ code: "A-02-03", zone: "A" }] },
      { id: "loc-x", name: "Head office" },
    ],
    movements: [mv("sku-tee-blk-m", 4, "A-02-03"), mv("sku-tee-wht-m", 2, "A-02-03", "loc-w", "held"), mv("sku-tee-red-m", 7, "A-02-03", "loc-s")],
  }) as unknown as SearchData;

const FOUNDER = { role: "founder" } as never;
const as = (role: string, status?: string) => ({ role, ...(status ? { status } : {}) }) as never;
const group = (out: SearchResult[], g: string) => out.filter((r) => r.group === g);
const groupsOf = (out: SearchResult[]) => [...new Set(out.map((r) => r.group))];
const WAREHOUSE_GROUPS = ["Arrivals", "Transfer batches", "Manifests", "Bins"];

describe("arrivals: matched by ARR, PO or LR/AWB number", () => {
  it.each(["arr-000001", "ARR-000001", "arr-0000", "000001", "  Arr-000001  "])("%j finds ARR-000001", (q) => {
    expect(group(searchAll(base(), q, FOUNDER), "Arrivals").map((r) => r.label)).toContain("ARR-000001");
  });

  it("opens the arrival view with a sub-line of PO number and carrier", () => {
    const [hit] = group(searchAll(base(), "arr-000001", FOUNDER), "Arrivals");
    expect(hit).toEqual({ id: "arr-a1", group: "Arrivals", label: "ARR-000001", sub: "PO-IN-000212 · VRL Logistics", href: "/warehouse/arrivals/view?id=a1" });
  });

  it("a PO number lands in both the Orders group and Arrivals, as two separate groups", () => {
    const out = searchAll(base(), "po-in-000212", FOUNDER);
    expect(group(out, "Orders").map((r) => r.label)).toEqual(["PO-IN-000212"]);
    expect(group(out, "Arrivals").map((r) => r.label)).toEqual(["ARR-000001"]);
    expect(groupsOf(out).indexOf("Orders")).toBeLessThan(groupsOf(out).indexOf("Arrivals"));
  });

  it("the warehouse role finds an arrival by its PO number", () => {
    const [hit] = group(searchAll(base(), "PO-IN-000300", as("warehouse")), "Arrivals");
    expect(hit).toMatchObject({ label: "ARR-000002", sub: "PO-IN-000300 · Blue Dart" });
  });

  it.each(["1234 5678 9012", "1234 5678", "5678 9012", " 1234 5678 9012 "])("an AWB with spaces %j finds the arrival", (q) => {
    expect(group(searchAll(base(), q, FOUNDER), "Arrivals").map((r) => r.label)).toEqual(["ARR-000002"]);
  });

  it("an LR number in lower case and partial finds the arrival", () => {
    expect(group(searchAll(base(), "vrl-771", FOUNDER), "Arrivals").map((r) => r.label)).toEqual(["ARR-000001"]);
  });

  it("an arrival whose PO is not in the list still shows, with no empty or undefined sub-line parts", () => {
    const d = { ...base(), arrivals: [{ id: "a9", number: "ARR-000009", poId: "gone", carrier: "Gati", lrAwbNo: "G-1" }] } as unknown as SearchData;
    const [hit] = group(searchAll(d, "arr-000009", FOUNDER), "Arrivals");
    expect(hit!.sub).toBe("Gati");
  });

  it("lists newest arrival numbers first", () => {
    expect(group(searchAll(base(), "arr-", FOUNDER), "Arrivals").map((r) => r.label)).toEqual(["ARR-000002", "ARR-000001"]);
  });
});

describe("transfer batches", () => {
  it.each(["tb-000001", "TB-0", "000001"])("%j finds TB-000001 and opens the batch view", (q) => {
    expect(group(searchAll(base(), q, FOUNDER), "Transfer batches")[0]).toEqual({
      id: "tb-tb1",
      group: "Transfer batches",
      label: "TB-000001",
      sub: "Tue · open",
      href: "/warehouse/transfer-batches/view?id=tb1",
    });
  });
});

describe("manifests: matched by MAN number or courier", () => {
  it.each(["delhi", "DELHIVERY", "elhiv", "Delhivery"])("courier %j finds MAN-0001", (q) => {
    expect(group(searchAll(base(), q, FOUNDER), "Manifests").map((r) => r.label)).toEqual(["MAN-0001"]);
  });

  it("a courier with a space matches in other case", () => {
    expect(group(searchAll(base(), "blue d", FOUNDER), "Manifests").map((r) => r.label)).toEqual(["MAN-0002"]);
  });

  it("a courier name finds the manifest, not an arrival with that carrier", () => {
    // Arrivals match on ARR, PO and LR/AWB only, not carrier.
    expect(group(searchAll(base(), "blue dart", FOUNDER), "Arrivals")).toEqual([]);
  });

  it("opens the manifest view with courier and status, newest first", () => {
    const out = group(searchAll(base(), "man-000", FOUNDER), "Manifests");
    expect(out.map((r) => r.label)).toEqual(["MAN-0002", "MAN-0001"]);
    expect(out[1]).toEqual({ id: "man-m1", group: "Manifests", label: "MAN-0001", sub: "Delhivery · open", href: "/warehouse/manifests/view?id=m1" });
  });
});

describe("bins: partial, case-insensitive code", () => {
  it.each([
    ["a-02", ["A-02-03", "A-02-03", "A-02-04"]],
    ["A-02-03", ["A-02-03", "A-02-03"]],
    ["02-03", ["A-02-03", "A-02-03"]],
    ["b-01-01", ["B-01-01"]],
  ])("%j finds %j", (q, labels) => {
    expect(group(searchAll(base(), q, FOUNDER), "Bins").map((r) => r.label)).toEqual(labels);
  });

  it("a code at two places lists both, each with its place, its own link and a unique id", () => {
    const hits = group(searchAll(base(), "a-02-03", FOUNDER), "Bins");
    expect(hits).toHaveLength(2);
    const w = hits.find((h) => h.sub.startsWith("Bhiwandi warehouse"))!;
    const s = hits.find((h) => h.sub.startsWith("Bandra store"))!;
    expect(w.href).toBe("/stock/locations/view?id=loc-w");
    expect(s.href).toBe("/stock/locations/view?id=loc-s");
    expect(w.id).not.toBe(s.id);
    // pieces are counted per place, not summed across the two bins with the same code
    expect(w.sub).toContain("6 pieces");
    expect(s.sub).toContain("7 pieces");
    expect(s.sub).not.toContain("13");
  });

  it("counts pieces in every state", () => {
    const [w] = group(searchAll(base(), "a-02-03", FOUNDER), "Bins").filter((h) => h.sub.startsWith("Bhiwandi"));
    expect(w!.sub).toBe("Bhiwandi warehouse · 6 pieces · Tee · Black, Tee · White");
  });

  it("an empty bin says 0 pieces and lists no style-colours", () => {
    const [hit] = group(searchAll(base(), "b-01-01", FOUNDER), "Bins");
    expect(hit!.sub).toBe("Bhiwandi warehouse · 0 pieces");
  });

  it("a bin emptied by movements (in then out) says 0 pieces", () => {
    const d = { ...base(), movements: [mv("sku-tee-blk-m", 5, "B-01-01"), mv("sku-tee-blk-m", -5, "B-01-01", "loc-w", "ready", 1)] } as unknown as SearchData;
    expect(group(searchAll(d, "b-01-01", FOUNDER), "Bins")[0]!.sub).toBe("Bhiwandi warehouse · 0 pieces");
  });

  it("a negative balance never shows as negative pieces", () => {
    const d = { ...base(), movements: [mv("sku-tee-blk-m", -3, "B-01-01")] } as unknown as SearchData;
    const sub = group(searchAll(d, "b-01-01", FOUNDER), "Bins")[0]!.sub;
    expect(sub).not.toMatch(/-\d+ piece/);
  });

  it("a location with no bins list is skipped without error", () => {
    const d = { ...base(), locations: [{ id: "loc-x", name: "Head office" }] } as unknown as SearchData;
    expect(group(searchAll(d, "a-02", FOUNDER), "Bins")).toEqual([]);
  });

  it("sorts bins by code in numeric order (A-2 before A-10)", () => {
    const d = { ...base(), locations: [{ id: "l", name: "W", bins: [{ code: "A-10", zone: "A" }, { code: "A-2", zone: "A" }, { code: "A-1", zone: "A" }] }], movements: [] } as unknown as SearchData;
    expect(group(searchAll(d, "a-", FOUNDER), "Bins").map((r) => r.label)).toEqual(["A-1", "A-2", "A-10"]);
  });
});

describe("bin top-2 style-colours", () => {
  const binSub = (movements: unknown[]) => group(searchAll({ ...base(), movements } as unknown as SearchData, "b-01-01", FOUNDER), "Bins")[0]!.sub;

  it("sums sizes of one colour before ranking: 3 M + 3 L black beats 5 white", () => {
    const sub = binSub([mv("sku-tee-blk-m", 3, "B-01-01"), mv("sku-tee-blk-l", 3, "B-01-01"), mv("sku-tee-wht-m", 5, "B-01-01"), mv("sku-tee-red-m", 1, "B-01-01")]);
    expect(sub).toBe("Bhiwandi warehouse · 12 pieces · Tee · Black, Tee · White");
  });

  it("orders the two by pieces, most first, whatever the movement order", () => {
    expect(binSub([mv("sku-tee-red-m", 1, "B-01-01"), mv("sku-tee-wht-m", 2, "B-01-01"), mv("sku-tee-blk-m", 9, "B-01-01")])).toBe("Bhiwandi warehouse · 12 pieces · Tee · Black, Tee · White");
  });

  it("a three-way tie still lists exactly two, and the same two on every call", () => {
    const ms = [mv("sku-tee-red-m", 2, "B-01-01"), mv("sku-tee-wht-m", 2, "B-01-01"), mv("sku-tee-blk-m", 2, "B-01-01")];
    const a = binSub(ms);
    expect(a).toMatch(/^Bhiwandi warehouse · 6 pieces · Tee · \w+, Tee · \w+$/);
    expect(binSub(ms)).toBe(a);
  });

  it("one style-colour lists one name with no trailing comma; one piece reads in the singular", () => {
    const sub = binSub([mv("sku-tee-blk-m", 1, "B-01-01")]);
    expect(sub).toBe("Bhiwandi warehouse · 1 piece · Tee · Black");
  });

  it("a SKU missing from the styles list shows its id, never undefined", () => {
    const sub = binSub([mv("sku-gone-x-m", 2, "B-01-01")]);
    expect(sub).toBe("Bhiwandi warehouse · 2 pieces · sku-gone-x-m");
  });

  it("works with no styles and no movements given at all", () => {
    const d = { ...base(), styles: undefined, movements: undefined } as unknown as SearchData;
    expect(group(searchAll(d, "a-02-03", FOUNDER), "Bins").map((r) => r.sub)).toEqual(["Bhiwandi warehouse · 0 pieces", "Bandra store · 0 pieces"]);
  });
});

describe("unknown or empty queries", () => {
  it.each(["zzz", "ARR-999999", "MAN-9", "Q-99-99"])("%j finds nothing in the warehouse groups", (q) => {
    const out = searchAll(base(), q, FOUNDER);
    for (const g of WAREHOUSE_GROUPS) expect(group(out, g)).toEqual([]);
  });

  it.each(["", "   "])("the blank query %j returns nothing", (q) => {
    expect(searchAll(base(), q, FOUNDER)).toEqual([]);
  });

  it("missing warehouse inputs are treated as empty", () => {
    const d = { pos: [], suppliers: [], materials: [], requisitions: [], rfqs: [], samples: [] } as SearchData;
    expect(searchAll(d, "arr-", FOUNDER)).toEqual([]);
  });
});

describe("gating by the Warehouse area", () => {
  const SEES = ["founder", "sourcing", "qc", "warehouse", "auditor"];
  const BLIND = ["store", "designer", "support", "finance"];

  it.each(SEES)("%s sees all four warehouse groups", (role) => {
    const d = base();
    expect(group(searchAll(d, "arr-0", as(role)), "Arrivals")).toHaveLength(2);
    expect(group(searchAll(d, "tb-0", as(role)), "Transfer batches")).toHaveLength(1);
    expect(group(searchAll(d, "man-0", as(role)), "Manifests")).toHaveLength(2);
    expect(group(searchAll(d, "a-02", as(role)), "Bins")).toHaveLength(3);
  });

  it.each(BLIND)("%s sees no warehouse group", (role) => {
    const d = base();
    for (const q of ["arr-0", "tb-0", "man-0", "a-02", "delhivery", "po-in-000212"]) {
      const out = searchAll(d, q, as(role));
      for (const g of WAREHOUSE_GROUPS) expect(group(out, g)).toEqual([]);
    }
  });

  it.each([...SEES, ...BLIND])("an inactive %s sees nothing at all", (role) => {
    expect(searchAll(base(), "arr-0", as(role, "inactive"))).toEqual([]);
    expect(searchAll(base(), "a-02", as(role, "inactive"))).toEqual([]);
  });

  it.each([null, undefined])("a %s user sees nothing", (u) => {
    expect(searchAll(base(), "arr-0", u)).toEqual([]);
  });

  it("an active-status warehouse user is the same as one with no status", () => {
    expect(searchAll(base(), "a-02", as("warehouse", "active"))).toEqual(searchAll(base(), "a-02", as("warehouse")));
  });

  it("sourcing (no Selling) still reaches the warehouse groups past the early return", () => {
    const out = searchAll(base(), "man-0001", as("sourcing"));
    expect(group(out, "Manifests").map((r) => r.label)).toEqual(["MAN-0001"]);
  });
});

describe("cap per group", () => {
  const many = (): SearchData =>
    ({
      ...base(),
      pos: Array.from({ length: 8 }, (_, i) => ({ id: `p${i}`, number: `PO-IN-00010${i}`, supplierId: "s1", purpose: "", lines: [] })),
      arrivals: Array.from({ length: 8 }, (_, i) => ({ id: `a${i}`, number: `ARR-00000${i}`, poId: `p${i}`, carrier: "VRL", lrAwbNo: `L${i}` })),
      batches: Array.from({ length: 8 }, (_, i) => ({ id: `tb${i}`, number: `TB-00000${i}`, dispatchDay: "Fri", status: "open", transferIds: [] })),
      manifests: Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, number: `MAN-000${i}`, courier: "DTDC", status: "open", shipmentIds: [] })),
      locations: [{ id: "l", name: "W", bins: Array.from({ length: 8 }, (_, i) => ({ code: `C-0${i}`, zone: "C" })) }],
    }) as unknown as SearchData;

  it.each([
    ["arr-", "Arrivals"],
    ["tb-", "Transfer batches"],
    ["man-", "Manifests"],
    ["dtdc", "Manifests"],
    ["c-0", "Bins"],
  ])("%j caps %s at PER_GROUP", (q, g) => {
    expect(group(searchAll(many(), q, FOUNDER), g)).toHaveLength(PER_GROUP);
  });

  it("exactly PER_GROUP rows are all shown; PER_GROUP + 1 is cut to PER_GROUP", () => {
    const at = (n: number) => ({ ...many(), manifests: Array.from({ length: n }, (_, i) => ({ id: `m${i}`, number: `MAN-000${i}`, courier: "DTDC", status: "open", shipmentIds: [] })) }) as unknown as SearchData;
    expect(group(searchAll(at(PER_GROUP), "man-", FOUNDER), "Manifests")).toHaveLength(PER_GROUP);
    expect(group(searchAll(at(PER_GROUP + 1), "man-", FOUNDER), "Manifests")).toHaveLength(PER_GROUP);
    expect(group(searchAll(at(PER_GROUP - 1), "man-", FOUNDER), "Manifests")).toHaveLength(PER_GROUP - 1);
  });

  it("a PO-number query caps Orders and Arrivals independently", () => {
    const out = searchAll(many(), "po-in-0001", FOUNDER);
    expect(group(out, "Orders")).toHaveLength(PER_GROUP);
    expect(group(out, "Arrivals")).toHaveLength(PER_GROUP);
  });
});

describe("group order", () => {
  const all = (): SearchData =>
    ({
      ...base(),
      pos: [{ id: "p1", number: "X-1", supplierId: "s1", purpose: "", lines: [] }],
      salesOrders: [{ id: "o1", number: "X-ORD", shipTo: { name: "n", city: "c" } }],
      transfers: [{ id: "t1", number: "X-TR", status: "requested" }],
      arrivals: [{ id: "a1", number: "ARR-0001", poId: "p1", carrier: "c", lrAwbNo: "X-LR" }],
      batches: [{ id: "b1", number: "TB-X", dispatchDay: "Tue", status: "open", transferIds: [] }],
      manifests: [{ id: "m1", number: "MAN-X", courier: "DTDC", status: "open", shipmentIds: [] }],
      locations: [{ id: "l", name: "W", bins: [{ code: "X-01", zone: "X" }] }],
    }) as unknown as SearchData;

  it("Buying, then Stock, then Selling, then Arrivals, Transfer batches, Manifests, Bins", () => {
    const g = groupsOf(searchAll(all(), "x", FOUNDER));
    expect(g).toEqual(["Orders", "Transfers", "Sales orders", ...WAREHOUSE_GROUPS]);
  });

  it("each group's rows are contiguous (one heading per group)", () => {
    const out = searchAll(all(), "x", FOUNDER).map((r) => r.group);
    const runs = out.filter((g, i) => i === 0 || out[i - 1] !== g);
    expect(runs).toEqual([...new Set(out)]);
  });

  it("the order is the same for a role without Selling (warehouse groups still last)", () => {
    const g = groupsOf(searchAll(all(), "x", as("sourcing")));
    expect(g).toEqual(["Orders", "Transfers", ...WAREHOUSE_GROUPS]);
  });

  it("result ids are unique", () => {
    const out = searchAll({ ...base(), locations: [...base().locations!, { id: "loc-w2", name: "Second", bins: [{ code: "A-02-03", zone: "A" }] }] } as unknown as SearchData, "a", FOUNDER);
    expect(new Set(out.map((r) => r.id)).size).toBe(out.length);
  });
});

describe("display", () => {
  it.each(["arr-", "tb-", "man-", "a-0", "b-0", "po-in", "delhi", "1234"])("%j: no undefined, null or NaN in any row; pieces are whole numbers", (q) => {
    for (const r of searchAll(base(), q, FOUNDER)) {
      const text = `${r.id} ${r.label} ${r.sub} ${r.href}`;
      expect(text).not.toMatch(/undefined|null|NaN/);
      const m = /(-?[\d.]+) pieces?/.exec(r.sub);
      if (r.group === "Bins") expect(m && Number.isInteger(Number(m[1]))).toBe(true);
    }
  });

  it("fractional-looking sums from many small moves still show whole pieces", () => {
    const ms = Array.from({ length: 10 }, (_, i) => mv("sku-tee-blk-m", 1, "B-01-01", "loc-w", "ready", i));
    const sub = group(searchAll({ ...base(), movements: ms } as unknown as SearchData, "b-01-01", FOUNDER), "Bins")[0]!.sub;
    expect(sub).toBe("Bhiwandi warehouse · 10 pieces · Tee · Black");
  });
});

describe("purity", () => {
  const deepFreeze = <T>(o: T): T => {
    if (o && typeof o === "object") {
      Object.values(o).forEach(deepFreeze);
      Object.freeze(o);
    }
    return o;
  };

  it("never mutates its inputs (frozen data does not throw, and a copy is unchanged)", () => {
    const d = base();
    const before = JSON.stringify(d);
    deepFreeze(d);
    for (const q of ["arr-", "po-in-000212", "1234 5678", "man-", "delhi", "a-02", "02-03", "b-01-01", "tb-"]) expect(() => searchAll(d, q, FOUNDER)).not.toThrow();
    expect(JSON.stringify(d)).toBe(before);
  });

  it("two calls give the same answer", () => {
    const d = base();
    expect(searchAll(d, "a-02", FOUNDER)).toEqual(searchAll(d, "a-02", FOUNDER));
  });
});
