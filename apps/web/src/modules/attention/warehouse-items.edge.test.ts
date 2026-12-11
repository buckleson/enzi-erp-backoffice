import type { Count } from "@enzi/domain/stock/count";
import type { Movement } from "@enzi/domain/stock/ledger";
import type { Arrival } from "@enzi/domain/warehouse/arrival";
import type { PickShort } from "@enzi/domain/warehouse/pick";
import { describe, expect, it } from "vitest";
import { buildAttention, itemsFor, type Attention, type AttentionData, type Person } from "./engine";

const founder: Person = { id: "u-f", name: "Sujith", role: "founder" };
const wh: Person = { id: "u-w", name: "Rajesh", role: "warehouse" };
const src: Person = { id: "u-s", name: "Aditi", role: "sourcing" };
const users = [founder, wh, src];
const base = (over: Partial<AttentionData>): AttentionData => ({
  pos: [], rfqs: [], samples: [], requisitions: [], contractItems: [], users, supplierName: () => "s", materialName: () => "m", ...over,
});
const build = (over: Partial<AttentionData>, today: string, u: Person[] = users) => buildAttention(base({ ...over, users: u }), founder, today);
const kind = (items: Attention[], k: string) => items.filter((i) => i.kind === k);
const text = (i: Attention) => [i.title, i.detail, i.body, i.deadline, i.ref, i.pill, i.dueAt, i.ownerId, ...i.actions.map((a) => `${a.label} ${a.href ?? ""}`)].join(" | ");

const SHORT_AT = "2026-12-10T09:00:00.000Z";
const short = (over: Partial<PickShort> = {}): PickShort => ({ id: "ps1", at: SHORT_AT, by: "R", locationId: "loc-w", binId: "A-02-03", skuId: "sku1", qty: 2, reason: "Gone", refType: "shipment", refId: "s1", createdAt: "", updatedAt: "", ...over });
const count = (over: Partial<Count> = {}): Count => ({ id: "c1", number: "CNT-000001", type: "section", locationId: "loc-w", zones: [], bins: ["A-02-03"], dueDate: "2026-12-11", counterId: "u-w", status: "approved", lines: [], decidedAt: "2026-12-10T12:00:00.000Z", createdBy: "u", createdAt: "", updatedAt: "", ...over }) as Count;
/** Bins "A-…" sit in zone A, "B-…" in zone B. */
const zoneOf = (_loc: string, bin: string) => bin.split("-")[0];
const shorts = (over: Partial<AttentionData>, s: PickShort[] = [short()]) => kind(build({ pickShorts: s, binZone: zoneOf, ...over }, "2026-12-11"), "pick-short");

describe("pick-short clears only on a covering count approved after the short", () => {
  it("a count approved before the short does not clear it", () => {
    expect(shorts({ counts: [count({ decidedAt: "2026-12-10T08:59:59.999Z" })] })).toHaveLength(1);
  });
  it("a count decided at the very instant of the short does not clear it; a millisecond later does", () => {
    expect(shorts({ counts: [count({ decidedAt: SHORT_AT })] })).toHaveLength(1);
    expect(shorts({ counts: [count({ decidedAt: "2026-12-10T09:00:00.001Z" })] })).toHaveLength(0);
  });
  it("an approved count with no decision time does not clear it", () => {
    expect(shorts({ counts: [count({ decidedAt: undefined })] })).toHaveLength(1);
  });
  it("a count at another place does not clear it, even a whole-place one", () => {
    expect(shorts({ counts: [count({ locationId: "loc-other" })] })).toHaveLength(1);
    expect(shorts({ counts: [count({ locationId: "loc-other", bins: [], zones: [] })] })).toHaveLength(1);
  });
  it("a zone count covering the bin's zone clears it; another zone does not", () => {
    expect(shorts({ counts: [count({ bins: [], zones: ["A"] })] })).toHaveLength(0);
    expect(shorts({ counts: [count({ bins: [], zones: ["B"] })] })).toHaveLength(1);
    expect(shorts({ counts: [count({ bins: [], zones: ["B", "A"] })] })).toHaveLength(0);
  });
  it("a zone count cannot clear a bin whose zone is unknown", () => {
    expect(shorts({ counts: [count({ bins: [], zones: ["A"] })], binZone: undefined })).toHaveLength(1);
    expect(shorts({ counts: [count({ bins: [], zones: ["A"] })], binZone: () => undefined })).toHaveLength(1);
  });
  it("a bin count of a different bin does not clear it; a list that includes the bin does", () => {
    expect(shorts({ counts: [count({ bins: ["A-02-04"] })] })).toHaveLength(1);
    expect(shorts({ counts: [count({ bins: ["A-02-04", "A-02-03"] })] })).toHaveLength(0);
  });
  it.each(["planned", "counting", "submitted", "review", "recount-requested", "cancelled"] as const)("a %s count (not approved) does not clear it", (status) => {
    expect(shorts({ counts: [count({ status })] })).toHaveLength(1);
  });
  it("a whole-place approved count clears a bin short", () => {
    expect(shorts({ counts: [count({ bins: [], zones: [] })] })).toHaveLength(0);
  });
  it("a loose short stays with a zone count or a bin count; only a whole-place count clears it", () => {
    const loose = [short({ binId: undefined })];
    expect(shorts({ counts: [count({ bins: [], zones: ["A"] })] }, loose)).toHaveLength(1);
    expect(shorts({ counts: [count({ bins: ["A-02-03"], zones: ["A"] })] }, loose)).toHaveLength(1);
    expect(shorts({ counts: [count({ bins: [], zones: [] })] }, loose)).toHaveLength(0);
    expect(shorts({ counts: [count({ bins: [], zones: [], locationId: "loc-other" })] }, loose)).toHaveLength(1);
  });
  it("one count clears only the shorts it came after", () => {
    const s = [short({ id: "early" }), short({ id: "late", at: "2026-12-10T13:00:00.000Z" })];
    expect(shorts({ counts: [count()] }, s).map((i) => i.recordId)).toEqual(["late"]);
  });
  it("no counts at all keeps every short; one item per short", () => {
    expect(shorts({ counts: undefined }, [short({ id: "a" }), short({ id: "b" })]).map((i) => i.id)).toEqual(["pick-short-a", "pick-short-b"]);
  });
});

describe("pick-short item", () => {
  it("is a warning on /stock/counts, due the next local day, crossing a month end", () => {
    const at = new Date(2026, 11, 31, 18, 0).toISOString();
    const [i] = kind(build({ pickShorts: [short({ at })] }, "2026-12-31"), "pick-short");
    expect(i).toMatchObject({ severity: "warning", recordHref: "/stock/counts", dueAt: "2027-01-01" });
    expect(i.actions[0]).toMatchObject({ label: "Count bin A-02-03", href: "/stock/counts" });
  });
  it("reads '1 piece' in the singular and falls back to the SKU id without a name", () => {
    const [i] = kind(build({ pickShorts: [short({ qty: 1 })] }, "2026-12-10"), "pick-short");
    expect(i.title).toMatch(/^1 piece of sku1 not found in A-02-03/);
  });
  it("names the receiving area for a loose short, with no 'undefined' anywhere", () => {
    const [i] = kind(build({ pickShorts: [short({ binId: undefined })] }, "2026-12-10"), "pick-short");
    expect(i.title).not.toMatch(/ in /);
    expect(i.detail).toBe("Receiving area");
    expect(text(i)).not.toMatch(/undefined|NaN|null/);
  });
});

const mv = (over: Partial<Movement>): Movement => ({ id: "m", at: new Date(2026, 11, 8, 10, 0).toISOString(), skuId: "sku1", locationId: "loc-w", state: "ready", ownerId: "co-in", qty: 5, kind: "receipt", by: "u", createdAt: "", updatedAt: "", ...over }) as Movement;
const stock = (movements: Movement[]) => ({ movements, stores: [], activeSkuIds: [] });
const warehouse = { id: "loc-w", name: "Bhiwandi" };
const waiting = (movements: Movement[], today = "2026-12-10", u: Person[] = users) => kind(build({ warehouse, stock: stock(movements) }, today, u), "putaway-waiting");

describe("putaway-waiting at the local-day boundary (00:30 local)", () => {
  it("pieces in at 00:30 two local days ago are flagged; at 00:30 yesterday they are not", () => {
    expect(waiting([mv({ at: new Date(2026, 11, 8, 0, 30).toISOString() })])).toHaveLength(1);
    expect(waiting([mv({ at: new Date(2026, 11, 9, 0, 30).toISOString() })])).toHaveLength(0);
  });
  it("23:59 yesterday is still only one day old; 23:59 two days ago is two", () => {
    expect(waiting([mv({ at: new Date(2026, 11, 9, 23, 59).toISOString() })])).toHaveLength(0);
    expect(waiting([mv({ at: new Date(2026, 11, 8, 23, 59).toISOString() })])).toHaveLength(1);
  });
  it("pieces in today are not flagged", () => {
    expect(waiting([mv({ at: new Date(2026, 11, 10, 0, 30).toISOString() })])).toHaveLength(0);
  });
  it("the boundary holds across a month end", () => {
    expect(waiting([mv({ at: new Date(2026, 10, 30, 0, 30).toISOString() })], "2026-12-02")).toHaveLength(1);
    expect(waiting([mv({ at: new Date(2026, 11, 1, 0, 30).toISOString() })], "2026-12-02")).toHaveLength(0);
  });
});

describe("putaway-waiting counts only unbinned, positive, old pieces", () => {
  it("pieces binned later are excluded; a part left unbinned is counted", () => {
    const later = new Date(2026, 11, 9, 11, 0).toISOString();
    expect(waiting([mv({}), mv({ id: "o", at: later, qty: -5, kind: "bin-move" }), mv({ id: "i", at: later, qty: 5, kind: "bin-move", binId: "A-01" })])).toHaveLength(0);
    const [i] = waiting([mv({}), mv({ id: "o", at: later, qty: -3, kind: "bin-move" }), mv({ id: "i", at: later, qty: 3, kind: "bin-move", binId: "A-01" })]);
    expect(i.title).toMatch(/^2 pieces at Bhiwandi/);
  });
  it("a zero or negative unbinned net raises nothing", () => {
    expect(waiting([mv({ qty: -5, kind: "adjustment" })])).toHaveLength(0);
    expect(waiting([mv({}), mv({ id: "x", qty: -5, kind: "adjustment" })])).toHaveLength(0);
    expect(waiting([mv({ qty: 3 }), mv({ id: "x", qty: -5, kind: "adjustment" })])).toHaveLength(0);
  });
  it("binned pieces alone raise nothing", () => {
    expect(waiting([mv({ binId: "A-01" })])).toHaveLength(0);
  });
  it("pieces at another place or in a state that is not put away raise nothing", () => {
    expect(waiting([mv({ locationId: "loc-other" })])).toHaveLength(0);
    expect(waiting([mv({ state: "awaiting-inspection" })])).toHaveLength(0);
    expect(waiting([mv({ state: "reserved" as Movement["state"] })])).toHaveLength(0);
  });
  it("held pieces wait for a bin too", () => {
    expect(waiting([mv({ state: "held" })])).toHaveLength(1);
  });
  it("no warehouse or no movements raises nothing", () => {
    expect(kind(build({ stock: stock([mv({})]) }, "2026-12-10"), "putaway-waiting")).toHaveLength(0);
    expect(kind(build({ warehouse }, "2026-12-10"), "putaway-waiting")).toHaveLength(0);
  });
  it("several lots: only the old lots count, due a day after the oldest", () => {
    const [i] = waiting([
      mv({ id: "l1", lotId: "L1", qty: 2, at: new Date(2026, 11, 5, 9, 0).toISOString() }),
      mv({ id: "l2", lotId: "L2", qty: 4, at: new Date(2026, 11, 7, 9, 0).toISOString() }),
      mv({ id: "l3", lotId: "L3", qty: 3, at: new Date(2026, 11, 9, 9, 0).toISOString() }),
    ]);
    expect(i.title).toMatch(/^6 pieces at Bhiwandi/);
    expect(i.dueAt).toBe("2026-12-06");
  });
  it("a fresh adding movement on the same SKU, state, owner and lot restarts its wait", () => {
    expect(waiting([mv({ qty: 2, at: new Date(2026, 11, 5, 9, 0).toISOString() }), mv({ id: "m2", qty: 3, at: new Date(2026, 11, 9, 9, 0).toISOString() })])).toHaveLength(0);
  });
  it("a fresh movement in a different lot does not restart another lot's wait", () => {
    const [i] = waiting([mv({ lotId: "L1", qty: 2, at: new Date(2026, 11, 5, 9, 0).toISOString() }), mv({ id: "m2", lotId: "L2", qty: 3, at: new Date(2026, 11, 9, 9, 0).toISOString() })]);
    expect(i.title).toMatch(/^2 pieces/);
  });
  it("is one item per place, singular for one piece, a warning with no undefined or NaN", () => {
    const all = waiting([mv({ qty: 1 })]);
    expect(all).toHaveLength(1);
    expect(all[0]).toMatchObject({ id: "putaway-loc-w-waiting", severity: "warning", recordHref: "/warehouse/putaway", ownerId: wh.id });
    expect(all[0]!.title).toMatch(/^1 piece at Bhiwandi/);
    expect(text(all[0]!)).not.toMatch(/undefined|NaN|null/);
  });
});

const NO_DOCS = { commercialInvoice: true, packingList: true, transportDocument: true, certificateOfOrigin: true, billOfEntry: true, insurance: true, inspectionCertificate: true };
const arrival = (over: Partial<Arrival> = {}): Arrival =>
  ({ id: "a1", number: "ARR-000001", poId: "po1", arrivedAt: "2026-12-08", documents: { ...NO_DOCS, certificateOfOrigin: false, transportDocument: false }, ...over }) as Arrival;
const arr = (over: Partial<AttentionData>, today = "2026-12-08", u: Person[] = users) => kind(build(over, today, u), "arrival-documents-missing");

describe("arrival-documents-missing", () => {
  it("a received arrival is excluded; a draft receipt or a receipt for another arrival does not count", () => {
    expect(arr({ arrivals: [arrival()], receipts: [{ id: "r", status: "posted", arrivalId: "a1", lines: [] } as never] })).toHaveLength(0);
    expect(arr({ arrivals: [arrival()], receipts: [{ id: "r", status: "draft", arrivalId: "a1", lines: [] } as never] })).toHaveLength(1);
    expect(arr({ arrivals: [arrival()], receipts: [{ id: "r", status: "posted", arrivalId: "a2", lines: [] } as never] })).toHaveLength(1);
  });
  it("all documents present raises nothing", () => {
    expect(arr({ arrivals: [arrival({ documents: NO_DOCS })] })).toHaveLength(0);
  });
  it("one item per arrival with documents missing, listed in the fixed order", () => {
    const items = arr({ arrivals: [arrival(), arrival({ id: "a2", number: "ARR-000002", documents: NO_DOCS }), arrival({ id: "a3", number: "ARR-000003" })] });
    expect(items.map((i) => i.recordId)).toEqual(["a1", "a3"]);
    expect(items[0]!.title).toMatch(/is missing: Bill of lading \/ airway bill, Certificate of origin$/);
  });
  it.each([
    ["2026-12-30", "2027-01-01"],
    ["2026-11-29", "2026-12-01"],
    ["2027-02-27", "2027-03-01"],
    ["2028-02-28", "2028-03-01"],
  ])("arrived %s is due %s (month and year ends)", (arrivedAt, due) => {
    const [i] = arr({ arrivals: [arrival({ arrivedAt })] }, arrivedAt);
    expect(i!.dueAt).toBe(due);
  });
  it("without a matching order the title has no 'for' and no undefined", () => {
    const [i] = arr({ arrivals: [arrival({ poId: "po-missing" })] });
    expect(i!.title).toMatch(/^Arrival ARR-000001 is missing:/);
    expect(text(i!)).not.toMatch(/undefined|NaN|null/);
  });
  it("names the order when it is known", () => {
    const [i] = arr({ arrivals: [arrival()], pos: [{ id: "po1", number: "PO-IN-000211", lines: [], status: "sent" } as never] });
    expect(i!.title).toMatch(/^Arrival ARR-000001 for PO-IN-000211 is missing:/);
    expect(i!.severity).toBe("warning");
  });
});

describe("owner fallback", () => {
  const off = (p: Person): Person => ({ ...p, status: "inactive" });
  it("a role with only inactive users falls back to the active founder", () => {
    const u = [off(wh), off(src), founder];
    expect(kind(build({ pickShorts: [short()] }, "2026-12-10", u), "pick-short")[0]!.ownerId).toBe(founder.id);
    expect(waiting([mv({})], "2026-12-10", u)[0]!.ownerId).toBe(founder.id);
    expect(arr({ arrivals: [arrival()] }, "2026-12-08", u)[0]!.ownerId).toBe(founder.id);
  });
  it("with the founder inactive too, the first active user owns it", () => {
    const other: Person = { id: "u-x", name: "Neha", role: "support" };
    const u = [off(founder), off(wh), off(src), other];
    expect(kind(build({ pickShorts: [short()] }, "2026-12-10", u), "pick-short")[0]!.ownerId).toBe(other.id);
    expect(waiting([mv({})], "2026-12-10", u)[0]!.ownerId).toBe(other.id);
    expect(arr({ arrivals: [arrival()] }, "2026-12-08", u)[0]!.ownerId).toBe(other.id);
  });
  it("the first active user in the role wins over a later one", () => {
    const wh2: Person = { id: "u-w2", name: "Second", role: "warehouse" };
    expect(kind(build({ pickShorts: [short()] }, "2026-12-10", [founder, off(wh), wh2, { ...wh2, id: "u-w3" }]), "pick-short")[0]!.ownerId).toBe("u-w2");
  });
});

describe("order and roles", () => {
  const data: Partial<AttentionData> = {
    pickShorts: [short({ id: "b" }), short({ id: "a" }), short({ id: "c", at: "2026-12-07T09:00:00.000Z" })],
    arrivals: [arrival({ id: "a9", number: "ARR-000009" }), arrival({ id: "a1", arrivedAt: "2026-12-06" })],
    warehouse,
    stock: stock([mv({})]),
  };
  it("is deterministic: the same items in the same order whatever the input order", () => {
    const one = build(data, "2026-12-10").map((i) => i.id);
    const rev = build({ ...data, pickShorts: [...data.pickShorts!].reverse(), arrivals: [...data.arrivals!].reverse(), stock: stock([mv({})]) }, "2026-12-10").map((i) => i.id);
    expect(rev).toEqual(one);
    const items = build(data, "2026-12-10");
    for (let n = 1; n < items.length; n++) expect(items[n - 1]!.dueAt <= items[n]!.dueAt).toBe(true);
    expect(one.filter((id) => id.startsWith("pick-short-"))).toEqual(["pick-short-c", "pick-short-a", "pick-short-b"]);
  });
  it("warehouse owns the pick shorts and the putaway; sourcing owns the arrivals", () => {
    const all = build(data, "2026-12-10");
    expect(itemsFor(all, wh).map((i) => i.kind).sort()).toEqual(["pick-short", "pick-short", "pick-short", "putaway-waiting"]);
    expect(itemsFor(all, src).map((i) => i.kind)).toEqual(["arrival-documents-missing", "arrival-documents-missing"]);
  });
});
