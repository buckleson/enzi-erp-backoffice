import { describe, expect, it } from "vitest";

import styleSeed from "@/src/data/seed/stock/styles.json";
import { PER_GROUP, searchAll, type SearchData } from "./search";

const mv = (skuId: string, qty: number, binId: string, state = "ready") => ({ id: `${skuId}${binId}${state}`, at: "2026-12-01T00:00:00.000Z", skuId, locationId: "loc-w", binId, state, ownerId: "co-in", qty, kind: "receipt" });
const d = {
  pos: [{ id: "p1", number: "PO-IN-000212", supplierId: "s1", purpose: "", lines: [] }],
  suppliers: [{ id: "s1", name: "Shree", country: "India", kind: "mill" }],
  materials: [],
  requisitions: [],
  rfqs: [],
  samples: [],
  styles: [],
  arrivals: [{ id: "a1", number: "ARR-000001", poId: "p1", carrier: "VRL", lrAwbNo: "VRL-77120" }],
  batches: [{ id: "tb1", number: "TB-000001", dispatchDay: "Tue", status: "open", transferIds: [] }],
  manifests: [{ id: "m1", number: "MAN-0001", courier: "Delhivery", status: "open" }],
  locations: [{ id: "loc-w", name: "Bhiwandi", bins: [{ code: "A-02-03", zone: "Z1" }, { code: "B-01-01", zone: "Z1" }] }],
  movements: [mv("sku-a", 4, "A-02-03"), mv("sku-b", 2, "A-02-03", "held")],
} as unknown as SearchData;

const run = (q: string, role: Parameters<typeof searchAll>[2] extends infer U ? U : never = { role: "warehouse" }) => searchAll(d, q, role);
const as = (role: string) => ({ role }) as never;

describe("Warehouse search", () => {
  it("finds an arrival by number, PO number or LR/AWB number and opens it", () => {
    for (const q of ["arr-000001", "po-in-000212", "vrl-77"]) expect(run(q).find((r) => r.group === "Arrivals")).toMatchObject({ group: "Arrivals", label: "ARR-000001", href: "/warehouse/arrivals/view?id=a1" });
  });
  it("finds a batch by number and a manifest by number or courier", () => {
    expect(run("tb-0")[0]).toMatchObject({ group: "Transfer batches", href: "/warehouse/transfer-batches/view?id=tb1" });
    expect(run("man-0001")[0]).toMatchObject({ group: "Manifests", href: "/warehouse/manifests/view?id=m1" });
    expect(run("delhi")[0]).toMatchObject({ group: "Manifests", label: "MAN-0001" });
  });
  it("finds a bin by code, case-insensitive and partial, linking to its place with pieces now", () => {
    const [hit] = run("a-02");
    expect(hit).toMatchObject({ group: "Bins", label: "A-02-03", href: "/stock/locations/view?id=loc-w" });
    expect(hit!.sub).toContain("Bhiwandi");
    expect(hit!.sub).toContain("6 pieces");
    expect(run("B-01-01")[0]!.sub).toContain("0 pieces");
  });
  it("lists the two style-colours with most pieces in the bin", () => {
    const withStyles = { ...d, styles: styleSeed, movements: [mv("sku-pace-tee-charcoal-m", 5, "A-02-03"), mv("sku-pace-tee-bone-m", 3, "A-02-03"), mv("sku-pace-tee-ember-m", 1, "A-02-03")] } as unknown as SearchData;
    const sub = searchAll(withStyles, "a-02-03", as("warehouse")).find((r) => r.group === "Bins")!.sub;
    expect(sub).toContain("9 pieces");
    expect(sub).toContain("Pace Tee · Charcoal, Pace Tee · Bone");
    expect(sub).not.toContain("Ember");
  });
  it("finds nothing for text that matches none", () => {
    expect(run("zzz")).toEqual([]);
  });
  it("is gated by the Warehouse area: founder, qc, warehouse, auditor and sourcing see it; store and designer do not", () => {
    for (const role of ["founder", "qc", "warehouse", "auditor", "sourcing"]) expect(searchAll(d, "arr-000001", as(role)).some((r) => r.group === "Arrivals")).toBe(true);
    for (const role of ["store", "designer", "support", "finance"]) expect(searchAll(d, "arr-000001", as(role)).some((r) => r.group === "Arrivals")).toBe(false);
  });
  it("caps each group and comes after the selling groups", () => {
    const many = { ...d, manifests: Array.from({ length: 8 }, (_, i) => ({ id: `m${i}`, number: `MAN-000${i}`, courier: "Delhivery", status: "open" })), salesOrders: [{ id: "o1", number: "MAN-ORD", shipTo: { name: "x", city: "y" } }] } as unknown as SearchData;
    const out = searchAll(many, "man-", as("founder"));
    expect(out.filter((r) => r.group === "Manifests")).toHaveLength(PER_GROUP);
    expect(out.findIndex((r) => r.group === "Sales orders")).toBeLessThan(out.findIndex((r) => r.group === "Manifests"));
  });
});
