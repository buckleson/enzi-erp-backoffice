import type { Count } from "@enzi/domain/stock/count";
import type { Movement } from "@enzi/domain/stock/ledger";
import type { Arrival } from "@enzi/domain/warehouse/arrival";
import type { PickShort } from "@enzi/domain/warehouse/pick";
import { describe, expect, it } from "vitest";
import { buildAttention, type Attention, type AttentionData, type Person } from "./engine";

const founder: Person = { id: "u-f", name: "Sujith", role: "founder" };
const wh: Person = { id: "u-w", name: "Rajesh", role: "warehouse" };
const src: Person = { id: "u-s", name: "Aditi", role: "sourcing" };
const users = [founder, wh, src];
const base = (over: Partial<AttentionData>): AttentionData => ({
  pos: [], rfqs: [], samples: [], requisitions: [], contractItems: [], users, supplierName: () => "s", materialName: () => "m", ...over,
});
const build = (over: Partial<AttentionData>, today: string, u: Person[] = users) => buildAttention(base({ ...over, users: u }), founder, today);
const kind = (items: Attention[], k: string) => items.filter((i) => i.kind === k);

const short = (over: Partial<PickShort> = {}): PickShort => ({ id: "ps1", at: "2026-12-10T09:00:00.000Z", by: "R", locationId: "loc-w", binId: "A-02-03", skuId: "sku1", qty: 2, reason: "Gone", refType: "shipment", refId: "s1", createdAt: "", updatedAt: "", ...over });
const count = (over: Partial<Count> = {}): Count => ({ id: "c1", number: "CNT-000001", type: "section", locationId: "loc-w", zones: [], bins: ["A-02-03"], dueDate: "2026-12-11", counterId: "u-w", status: "approved", lines: [], decidedAt: "2026-12-10T12:00:00.000Z", createdBy: "u", createdAt: "", updatedAt: "", ...over }) as Count;

describe("pick-short", () => {
  it("is raised per short for the first warehouse user, due the next day, with the bin to count", () => {
    const [i] = kind(build({ pickShorts: [short()] }, "2026-12-10"), "pick-short");
    expect(i).toMatchObject({ ownerId: wh.id, dueAt: "2026-12-11" });
    expect(i.actions[0]!.label).toBe("Count bin A-02-03");
  });
  it("says to count the receiving area when there was no bin", () => {
    const [i] = kind(build({ pickShorts: [short({ binId: undefined })] }, "2026-12-10"), "pick-short");
    expect(i.actions[0]!.label).toBe("Count the receiving area");
  });
  it("falls back to the founder when no warehouse user is active", () => {
    const [i] = kind(build({ pickShorts: [short()] }, "2026-12-10", [founder, { ...wh, status: "inactive" }]), "pick-short");
    expect(i.ownerId).toBe(founder.id);
  });
  it("clears once an approved count of that bin is decided after the short, not before", () => {
    expect(kind(build({ pickShorts: [short()], counts: [count()] }, "2026-12-11"), "pick-short")).toHaveLength(0);
    expect(kind(build({ pickShorts: [short()], counts: [count({ decidedAt: "2026-12-10T08:00:00.000Z" })] }, "2026-12-11"), "pick-short")).toHaveLength(1);
    expect(kind(build({ pickShorts: [short()], counts: [count({ status: "review" })] }, "2026-12-11"), "pick-short")).toHaveLength(1);
    expect(kind(build({ pickShorts: [short()], counts: [count({ bins: ["B-01-01"] })] }, "2026-12-11"), "pick-short")).toHaveLength(1);
  });
  it("a zone count covers the bin, a whole-place count covers loose pieces", () => {
    const zoneOf = () => "Z1";
    expect(kind(build({ pickShorts: [short()], counts: [count({ bins: [], zones: ["Z1"] })], binZone: zoneOf }, "2026-12-11"), "pick-short")).toHaveLength(0);
    expect(kind(build({ pickShorts: [short({ binId: undefined })], counts: [count()] }, "2026-12-11"), "pick-short")).toHaveLength(1);
    expect(kind(build({ pickShorts: [short({ binId: undefined })], counts: [count({ bins: [] })] }, "2026-12-11"), "pick-short")).toHaveLength(0);
  });
  it("due date follows the local day of the short, not the UTC day", () => {
    const at = new Date(2026, 11, 10, 23, 30).toISOString();
    const [i] = kind(build({ pickShorts: [short({ at })] }, "2026-12-10"), "pick-short");
    expect(i.dueAt).toBe("2026-12-11");
  });
});

const mv = (over: Partial<Movement>): Movement => ({ id: "m", at: "2026-12-08T10:00:00.000Z", skuId: "sku1", locationId: "loc-w", state: "ready", ownerId: "co-in", qty: 5, kind: "receipt", by: "u", createdAt: "", updatedAt: "", ...over }) as Movement;
const stock = (movements: Movement[]) => ({ movements, stores: [], activeSkuIds: [] });
const warehouse = { id: "loc-w", name: "Bhiwandi" };

describe("putaway-waiting", () => {
  it("is one item per place with the piece count once pieces have waited over a day", () => {
    const [i] = kind(build({ warehouse, stock: stock([mv({}), mv({ id: "m2", skuId: "sku2", qty: 3 })]) }, "2026-12-10"), "putaway-waiting");
    expect(i).toMatchObject({ ownerId: wh.id, recordHref: "/warehouse/putaway" });
    expect(i.title).toContain("8 pieces");
  });
  it("waits: pieces that arrived yesterday are not flagged yet", () => {
    expect(kind(build({ warehouse, stock: stock([mv({ at: "2026-12-09T10:00:00.000Z" })]) }, "2026-12-10"), "putaway-waiting")).toHaveLength(0);
    expect(kind(build({ warehouse, stock: stock([mv({ at: "2026-12-09T10:00:00.000Z" })]) }, "2026-12-11"), "putaway-waiting")).toHaveLength(1);
  });
  it("clears once the pieces are in a bin", () => {
    expect(kind(build({ warehouse, stock: stock([mv({}), mv({ id: "m2", qty: -5, kind: "bin-move" }), mv({ id: "m3", qty: 5, kind: "bin-move", binId: "A-01" })]) }, "2026-12-10"), "putaway-waiting")).toHaveLength(0);
  });
  it("uses the local day of the movement", () => {
    const at = new Date(2026, 11, 8, 23, 30).toISOString();
    expect(kind(build({ warehouse, stock: stock([mv({ at })]) }, "2026-12-10"), "putaway-waiting")).toHaveLength(1);
    const late = new Date(2026, 11, 9, 0, 30).toISOString();
    expect(kind(build({ warehouse, stock: stock([mv({ at: late })]) }, "2026-12-10"), "putaway-waiting")).toHaveLength(0);
  });
  it("falls back to the founder when no warehouse user is active", () => {
    const [i] = kind(build({ warehouse, stock: stock([mv({})]) }, "2026-12-10", [founder]), "putaway-waiting");
    expect(i.ownerId).toBe(founder.id);
  });
});

const arrival = (over: Partial<Arrival> = {}): Arrival =>
  ({ id: "a1", number: "ARR-000001", poId: "po1", arrivedAt: "2026-12-08", documents: { commercialInvoice: true, packingList: true, transportDocument: true, certificateOfOrigin: false, billOfEntry: true, insurance: true, inspectionCertificate: false }, ...over }) as Arrival;

describe("arrival-documents-missing", () => {
  it("is raised for sourcing, due arrival + 2 days, listing what is missing, linked to the arrival", () => {
    const [i] = kind(build({ arrivals: [arrival()] }, "2026-12-08"), "arrival-documents-missing");
    expect(i).toMatchObject({ ownerId: src.id, dueAt: "2026-12-10", recordHref: "/warehouse/arrivals/view?id=a1" });
    expect(i.title).toContain("Certificate of origin");
    expect(i.title).toContain("Inspection certificate");
  });
  it("clears when the documents are complete or the goods are received", () => {
    const all = { commercialInvoice: true, packingList: true, transportDocument: true, certificateOfOrigin: true, billOfEntry: true, insurance: true, inspectionCertificate: true };
    expect(kind(build({ arrivals: [arrival({ documents: all })] }, "2026-12-08"), "arrival-documents-missing")).toHaveLength(0);
    expect(kind(build({ arrivals: [arrival()], receipts: [{ id: "r", status: "posted", arrivalId: "a1", lines: [] } as never] }, "2026-12-08"), "arrival-documents-missing")).toHaveLength(0);
  });
  it("falls back to the founder when no sourcing user is active, and uses the local arrival day", () => {
    const at = new Date(2026, 11, 8, 23, 30).toISOString();
    const [i] = kind(build({ arrivals: [arrival({ arrivedAt: at })] }, "2026-12-08", [founder]), "arrival-documents-missing");
    expect(i).toMatchObject({ ownerId: founder.id, dueAt: "2026-12-10" });
  });
});
