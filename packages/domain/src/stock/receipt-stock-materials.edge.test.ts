// S5.4 edges: fabric, trim and packaging receipts enter the ledger as ready stock under the material id (ADR-047; diff + AC only).
import { describe, expect, it } from "vitest";
import type { Receipt } from "../procurement/receipt";
import { MovementSchema, validateMovementBatch, type NewMovement } from "./ledger";
import { receiptMovements } from "./receipt-stock";

const AT = "2026-12-11T00:00:00.000Z";
const jogger = { id: "mat-gar", name: "Drift Jogger", kind: "garment" as const, styleCode: "flex-jogger", colourCode: "charcoal" };
const fabric = { id: "mat-fab", name: "Jersey", kind: "fabric" as const };
const trim = { id: "mat-zip", name: "Zip", kind: "trim" as const };
const pack = { id: "mat-box", name: "Box", kind: "packaging" as const };
const MATS = [jogger, fabric, trim, pack];

type Line = Receipt["lines"][number];
const mLine = (materialId: string, qty: number, over: Partial<Line> = {}): Line => ({ poLineId: "a", materialId, uom: "m", qty, qc: "awaiting-inspection", ...over });
const gLine = (over: Partial<Line> = {}): Line => ({
  poLineId: "g",
  materialId: "mat-gar",
  uom: "pcs",
  qty: 30,
  qc: "awaiting-inspection",
  sizes: [
    { size: "S", qty: 10 },
    { size: "M", qty: 20 },
  ],
  ...over,
});
const rc = (lines: Line[], over: Partial<Pick<Receipt, "id" | "locationId">> = {}) => ({ id: "rcp-1", locationId: "loc-bhiwandi", lines, ...over });
const post = (lines: Line[], owner = "co-in", skuExists?: (id: string) => boolean) => receiptMovements(rc(lines), owner, MATS, "Rajesh", AT, skuExists);
const brief = (out: NewMovement[]) => out.map((m) => [m.skuId, m.state, m.qty]);

describe("edge: each non-garment kind posts ready stock under its material id", () => {
  it.each([
    ["fabric", "mat-fab"],
    ["trim", "mat-zip"],
    ["packaging", "mat-box"],
  ])("%s", (_kind, id) => {
    const [m, ...rest] = post([mLine(id, 4)]);
    expect(rest).toEqual([]);
    expect(m).toEqual({ at: AT, skuId: id, locationId: "loc-bhiwandi", state: "ready", ownerId: "co-in", qty: 4, kind: "receipt", refType: "receipt", refId: "rcp-1", by: "Rajesh" });
  });

  it("the owner is the company passed in (the PO's company), not a default", () => {
    expect(post([mLine("mat-fab", 1)], "co-sg")[0]!.ownerId).toBe("co-sg");
  });

  it("the place is the receipt's place", () => {
    expect(receiptMovements(rc([mLine("mat-fab", 1)], { locationId: "loc-kavya" }), "co-in", MATS, "x", AT)[0]!.locationId).toBe("loc-kavya");
  });
});

describe("edge: quantities", () => {
  it("fractional metres post as they are; the smallest 3-decimal amount posts", () => {
    expect(brief(post([mLine("mat-fab", 12.75)]))).toEqual([["mat-fab", "ready", 12.75]]);
    expect(brief(post([mLine("mat-fab", 0.001)]))).toEqual([["mat-fab", "ready", 0.001]]);
  });

  it("zero and negative lines post nothing", () => {
    expect(post([mLine("mat-fab", 0)])).toEqual([]);
    expect(post([mLine("mat-fab", -5)])).toEqual([]);
  });

  it("several lines of the same material become one row with the sum, without floating-point residue", () => {
    expect(brief(post([mLine("mat-fab", 0.1), mLine("mat-fab", 0.2), mLine("mat-fab", 0, { poLineId: "z" })]))).toEqual([["mat-fab", "ready", 0.3]]);
  });

  it("more than 3 decimals is rounded, so the stored schema accepts every row", () => {
    const out = post([mLine("mat-fab", 1.23456), mLine("mat-zip", 2.0004)]);
    expect(brief(out)).toEqual([
      ["mat-fab", "ready", 1.235],
      ["mat-zip", "ready", 2],
    ]);
    for (const m of out) expect(MovementSchema.safeParse({ ...m, id: "m", createdAt: "t", updatedAt: "t" }).success).toBe(true);
  });

  it("two different materials stay apart", () => {
    expect(brief(post([mLine("mat-fab", 10), mLine("mat-zip", 3), mLine("mat-fab", 5)]))).toEqual([
      ["mat-fab", "ready", 15],
      ["mat-zip", "ready", 3],
    ]);
  });
});

describe("edge: damaged never posts", () => {
  it("only the good qty posts; damaged is never added", () => {
    expect(brief(post([mLine("mat-fab", 500, { damagedQty: 20, shippedQty: 520 })]))).toEqual([["mat-fab", "ready", 500]]);
  });

  it("damaged larger than the good qty is not subtracted (no negative row)", () => {
    expect(brief(post([mLine("mat-fab", 5, { damagedQty: 10 })]))).toEqual([["mat-fab", "ready", 5]]);
  });

  it("an all-damaged line (qty 0) posts nothing", () => {
    expect(post([mLine("mat-zip", 0, { damagedQty: 8, shippedQty: 8 })])).toEqual([]);
  });
});

describe("edge: mixed garment and material receipts", () => {
  it("garment lines are unchanged (awaiting inspection per SKU), materials are ready, both under the same receipt", () => {
    const out = post([mLine("mat-fab", 50), gLine(), mLine("mat-box", 2)]);
    expect(brief(out)).toEqual([
      ["sku-flex-jogger-charcoal-s", "awaiting-inspection", 10],
      ["sku-flex-jogger-charcoal-m", "awaiting-inspection", 20],
      ["mat-fab", "ready", 50],
      ["mat-box", "ready", 2],
    ]);
    expect(out.every((m) => m.kind === "receipt" && m.refId === "rcp-1" && m.ownerId === "co-in")).toBe(true);
  });

  it("a garment line without sizes still writes nothing, while its fabric line posts", () => {
    expect(brief(post([gLine({ sizes: undefined }), mLine("mat-fab", 3)]))).toEqual([["mat-fab", "ready", 3]]);
  });

  it("an unlinked garment still refuses the whole receipt, fabric included", () => {
    const loose = { ...jogger, styleCode: undefined };
    expect(() => receiptMovements(rc([mLine("mat-fab", 3), gLine()]), "co-in", [loose, fabric], "x", AT)).toThrow(/not linked to a style/);
  });

  it("the catalogue check applies to garment SKUs only, never to a material id", () => {
    expect(brief(post([mLine("mat-fab", 3)], "co-in", () => false))).toEqual([["mat-fab", "ready", 3]]);
    expect(() => post([mLine("mat-fab", 3), gLine()], "co-in", (id) => id.startsWith("mat-"))).toThrow(/not in the style catalogue/);
  });

  it("a material that is not in the materials list posts nothing and does not throw", () => {
    expect(post([mLine("mat-unknown", 9)])).toEqual([]);
  });

  it("a material row is a positive receipt, so the ledger guard accepts it on an empty ledger", () => {
    expect(validateMovementBatch([], post([mLine("mat-fab", 0.5), gLine()]))).toEqual([]);
  });
});
