// S5.17 edges: the four Making attention items (tech pack to approve, production late, inspection due, re-inspection needed).
import type { PurchaseOrder } from "@enzi/domain/procurement/purchase-order";
import type { Inspection } from "@enzi/domain/production/inspection";
import type { ProductionOrder } from "@enzi/domain/production/order";
import type { TechPack } from "@enzi/domain/production/tech-pack";
import { describe, expect, it } from "vitest";
import { buildAttention, itemsFor, type Attention, type AttentionData, type Person } from "./engine";

const TODAY = "2026-12-13";
const founder: Person = { id: "u-f", name: "Sujith", role: "founder" };
const auditor: Person = { id: "u-a", name: "Anil", role: "auditor" };
const src: Person = { id: "u-s", name: "Aditi", role: "sourcing" };
const src2: Person = { id: "u-s2", name: "Ravi", role: "sourcing" };
const qc: Person = { id: "u-q", name: "Meera", role: "qc" };
const qc2: Person = { id: "u-q2", name: "Lata", role: "qc" };
const designer: Person = { id: "u-d", name: "Kabir", role: "designer" };
const users = [founder, auditor, src, src2, qc, designer];

const PLACES: Record<string, string> = { "loc-shree": "Shree Textiles Surat", "loc-kavya": "Kavya Apparels Tiruppur" };
const base = (over: Partial<AttentionData>): AttentionData => ({
  pos: [], rfqs: [], samples: [], requisitions: [], contractItems: [], users,
  supplierName: () => "s", materialName: () => "m", locationName: (id) => PLACES[id] ?? "a place", ...over,
});
const build = (over: Partial<AttentionData>, today = TODAY) => buildAttention(base(over), founder, today);
const kind = (items: Attention[], k: Attention["kind"]) => items.filter((i) => i.kind === k);
const MAKING = ["techpack-awaiting", "production-late", "inspection-due", "reinspection-needed"];
const making = (items: Attention[]) => items.filter((i) => MAKING.includes(i.kind));

const pack = (over: Partial<TechPack> = {}): TechPack => ({
  id: "tp1", number: "TP-000009", styleId: "sty-x", version: 2, status: "in-review", constructionNotes: "", changeNote: "", poms: [], bom: [], cmtRate: 0, currency: "INR", attachments: [],
  history: [
    { at: "2026-12-01T10:00:00.000Z", by: "Kabir Menon", text: "Kabir Menon created version 2 from version 1." },
    { at: "2026-12-12T10:00:00.000Z", by: "Kabir Menon", text: "Kabir Menon sent version 2 for approval." },
  ],
  createdAt: "", updatedAt: "", ...over,
});
const FUTURE = { cut: "2026-12-20", stitch: "2026-12-22", finish: "2026-12-24", pack: "2026-12-26", final: "2026-12-28", exFactory: "2026-12-30" };
const order = (over: Partial<ProductionOrder> = {}, plan: Partial<ProductionOrder["plan"]> = {}): ProductionOrder => ({
  id: "prd1", number: "PRD-000009", poId: "po1", poLineId: "l1", styleId: "sty-x", colourCode: "ember", techPackId: "tp1", techPackVersion: 1, fabricBy: "enzi",
  sizeRatio: [{ size: "M", qty: 10 }], plan: { ...FUTURE, ...plan }, reports: [], lateReasons: {}, status: "in-production", history: [], createdAt: "", updatedAt: "", ...over,
});
/** Only the owner matters here; a closed order with no lines raises nothing of its own. */
const po = (ownerId: string) => ({ id: "po1", number: "PO-IN-000001", status: "closed", ownerId, lines: [], history: [], charges: { freight: 0, insurance: 0, duty: 0, other: 0 } }) as unknown as PurchaseOrder;
const ins = (over: Partial<Inspection> = {}): Inspection => ({
  id: "ins1", number: "INS-000009", kind: "mill", locationId: "loc-shree", plannedOn: TODAY, lotSize: 100, round: 1, status: "planned", defects: [], measurements: [], evidence: [], history: [], createdAt: "", updatedAt: "", ...over,
});
const late = (over: Partial<AttentionData>, today = TODAY) => kind(build({ pos: [po("u-s2")], ...over }, today), "production-late");
const failed = (over: Partial<Inspection> = {}) => ins({ status: "failed", outcome: "rework", plannedOn: "2026-12-11", ...over });

describe("techpack-awaiting (AC 1)", () => {
  it("one per in-review pack, for the founder, warning, linked, saying who sent which version", () => {
    const [i, ...rest] = kind(build({ techPacks: [pack()] }), "techpack-awaiting");
    expect(rest).toHaveLength(0);
    expect(i).toMatchObject({ ownerId: "u-f", severity: "warning", recordHref: "/making/tech-packs/view?id=tp1", detail: "v2 sent by Kabir Menon", ref: "TP-000009" });
  });
  it.each(["draft", "approved", "superseded"] as const)("a %s pack has no item", (status) => {
    expect(kind(build({ techPacks: [pack({ status })] }), "techpack-awaiting")).toHaveLength(0);
  });
  it("two packs in review give two items, one each", () => {
    const items = kind(build({ techPacks: [pack(), pack({ id: "tp2", number: "TP-000010" })] }), "techpack-awaiting");
    expect(items.map((i) => i.recordId).sort()).toEqual(["tp1", "tp2"]);
  });
  it("a pack sent back and resent names the latest sender", () => {
    const history = [
      { at: "2026-12-01T10:00:00.000Z", by: "Kabir Menon", text: "Kabir Menon sent version 2 for approval." },
      { at: "2026-12-02T10:00:00.000Z", by: "Sujith", text: "Sujith sent version 2 back to draft: fix the hem." },
      { at: "2026-12-03T10:00:00.000Z", by: "Asha Rao", text: "Asha Rao sent version 2 for approval." },
    ];
    expect(kind(build({ techPacks: [pack({ history })] }), "techpack-awaiting")[0]!.detail).toBe("v2 sent by Asha Rao");
  });
  it("no history still reads as a sentence, never undefined", () => {
    const [i] = kind(build({ techPacks: [pack({ history: [] })] }), "techpack-awaiting");
    expect(i!.detail).toMatch(/^v2 /);
    expect(i!.detail).not.toMatch(/undefined/);
  });
  it("is not on a designer's or qc user's list", () => {
    const items = build({ techPacks: [pack()] });
    expect(kind(itemsFor(items, designer), "techpack-awaiting")).toHaveLength(0);
    expect(kind(itemsFor(items, qc), "techpack-awaiting")).toHaveLength(0);
  });
});

describe("production-late (AC 2)", () => {
  it("a stage due yesterday is late: warning, for the active PO owner, linked", () => {
    const [i, ...rest] = late({ productionOrders: [order({}, { cut: "2026-12-12" })] });
    expect(rest).toHaveLength(0);
    expect(i).toMatchObject({ ownerId: "u-s2", severity: "warning", recordHref: "/making/production-orders/view?id=prd1", ref: "PRD-000009" });
    expect(i!.detail).toMatch(/Cut/);
  });
  it("a stage due today is not late", () => {
    expect(late({ productionOrders: [order({}, { cut: TODAY })] })).toHaveLength(0);
  });
  it("a late stage reported done is not late", () => {
    const reports = [{ stage: "cut" as const, on: "2026-12-12", in: 10, good: 10, rejected: 0, done: true, note: "", by: "x", at: "2026-12-12T10:00:00.000Z" }];
    expect(late({ productionOrders: [order({ reports }, { cut: "2026-12-12" })] })).toHaveLength(0);
  });
  it("a late stage with a report not marked done is still late", () => {
    const reports = [{ stage: "cut" as const, on: "2026-12-12", in: 10, good: 4, rejected: 0, note: "", by: "x", at: "2026-12-12T10:00:00.000Z" }];
    expect(late({ productionOrders: [order({ reports }, { cut: "2026-12-12" })] })).toHaveLength(1);
  });
  it("ex-factory past is critical; ex-factory today is not", () => {
    const all = { cut: "2026-12-01", stitch: "2026-12-02", finish: "2026-12-03", pack: "2026-12-04", final: "2026-12-05" };
    expect(late({ productionOrders: [order({}, { ...all, exFactory: "2026-12-12" })] })[0]!.severity).toBe("critical");
    expect(late({ productionOrders: [order({}, { ...all, exFactory: TODAY })] })[0]!.severity).toBe("warning");
  });
  it("names every late stage and the recorded late reason with its note", () => {
    const lateReasons = { stitch: { reason: "material-delay" as const, note: "Yarn stuck at port", by: "Aditi", at: "2026-12-12T10:00:00.000Z" } };
    const [i] = late({ productionOrders: [order({ lateReasons }, { cut: "2026-12-11", stitch: "2026-12-12" })] });
    expect(i!.detail).toMatch(/Cut/);
    expect(i!.detail).toMatch(/Stitch/);
    expect(i!.detail).toContain("Material delay");
    expect(i!.detail).toContain("Yarn stuck at port");
  });
  it("a late reason recorded on a stage that is not late is left out", () => {
    const lateReasons = { finish: { reason: "transport" as const, by: "Aditi", at: "2026-12-12T10:00:00.000Z" } };
    const [i] = late({ productionOrders: [order({ lateReasons }, { cut: "2026-12-12" })] });
    expect(i!.detail).not.toContain("Transport");
  });
  it("a closed order is never late", () => {
    expect(late({ productionOrders: [order({ status: "closed" }, { cut: "2026-12-01", exFactory: "2026-12-05" })] })).toHaveLength(0);
  });
  it("a planned order past its cut date is late", () => {
    expect(late({ productionOrders: [order({ status: "planned" }, { cut: "2026-12-12" })] })).toHaveLength(1);
  });
  it("an inactive PO owner falls back to the first active sourcing user", () => {
    const u = [founder, src, { ...src2, status: "inactive" as const }, qc];
    expect(late({ users: u, productionOrders: [order({}, { cut: "2026-12-12" })] })[0]!.ownerId).toBe("u-s");
  });
  it("skips an inactive sourcing user when falling back", () => {
    const u = [founder, { ...src, status: "inactive" as const }, src2, qc];
    expect(late({ pos: [po("u-gone")], users: u, productionOrders: [order({}, { cut: "2026-12-12" })] })[0]!.ownerId).toBe("u-s2");
  });
  it("with no active sourcing user it goes to the founder", () => {
    const u = [founder, { ...src, status: "inactive" as const }, { ...src2, status: "inactive" as const }, qc];
    expect(late({ users: u, productionOrders: [order({}, { cut: "2026-12-12" })] })[0]!.ownerId).toBe("u-f");
  });
  it("a PO owner who is not a user, or a missing PO, falls back to sourcing", () => {
    expect(late({ pos: [po("u-ghost")], productionOrders: [order({}, { cut: "2026-12-12" })] })[0]!.ownerId).toBe("u-s");
    expect(late({ pos: [], productionOrders: [order({}, { cut: "2026-12-12" })] })[0]!.ownerId).toBe("u-s");
  });
  it("is on the owner's list only, not on qc's or the other sourcing user's", () => {
    const items = build({ pos: [po("u-s2")], productionOrders: [order({}, { cut: "2026-12-12" })] });
    expect(kind(itemsFor(items, src2), "production-late")).toHaveLength(1);
    expect(kind(itemsFor(items, src), "production-late")).toHaveLength(0);
    expect(kind(itemsFor(items, qc), "production-late")).toHaveLength(0);
  });
});

describe("inspection-due (AC 3)", () => {
  it("a planned inspection due today is an item for the qc user, naming kind and place, linked", () => {
    const [i, ...rest] = kind(build({ inspections: [ins()] }), "inspection-due");
    expect(rest).toHaveLength(0);
    expect(i).toMatchObject({ ownerId: "u-q", severity: "warning", recordHref: "/making/inspections/view?id=ins1", detail: "Mill · Shree Textiles Surat", ref: "INS-000009" });
  });
  it("overdue counts; tomorrow does not", () => {
    expect(kind(build({ inspections: [ins({ plannedOn: "2026-12-11" })] }), "inspection-due")).toHaveLength(1);
    expect(kind(build({ inspections: [ins({ plannedOn: "2026-12-14" })] }), "inspection-due")).toHaveLength(0);
  });
  it.each(["passed", "failed"] as const)("a %s inspection is not due", (status) => {
    expect(kind(build({ inspections: [ins({ status })] }), "inspection-due")).toHaveLength(0);
  });
  it("two active qc users get one item each; an inactive qc user gets none", () => {
    const items = kind(build({ users: [...users, qc2, { id: "u-q3", name: "Off", role: "qc", status: "inactive" }], inspections: [ins()] }), "inspection-due");
    expect(items.map((i) => i.ownerId).sort()).toEqual(["u-q", "u-q2"]);
    expect(new Set(items.map((i) => i.id)).size).toBe(2);
  });
  it("with no active qc user there is no item", () => {
    expect(kind(build({ users: [founder, src], inspections: [ins()] }), "inspection-due")).toHaveLength(0);
  });
  it("is not on a sourcing user's or designer's list", () => {
    const items = build({ inspections: [ins()] });
    expect(kind(itemsFor(items, src), "inspection-due")).toHaveLength(0);
    expect(kind(itemsFor(items, designer), "inspection-due")).toHaveLength(0);
  });
});

describe("reinspection-needed (AC 4)", () => {
  const reins = (list: Inspection[], u = users) => kind(build({ users: u, inspections: list }), "reinspection-needed");
  it("a failed lot sent to rework with no later round is critical for the qc user, linked", () => {
    const [i, ...rest] = reins([failed()]);
    expect(rest).toHaveLength(0);
    expect(i).toMatchObject({ ownerId: "u-q", severity: "critical", recordHref: "/making/inspections/view?id=ins1", recordId: "ins1" });
  });
  it("a later round only planned keeps the item (and the planned round may be due itself)", () => {
    const items = build({ inspections: [failed(), ins({ id: "ins2", number: "INS-000010", previousId: "ins1", round: 2, plannedOn: "2026-12-15" })] });
    expect(kind(items, "reinspection-needed").map((i) => i.recordId)).toEqual(["ins1"]);
    expect(kind(items, "inspection-due")).toHaveLength(0);
  });
  it("a later round failed-then-passed chain clears every round", () => {
    const chain = [
      failed(),
      failed({ id: "ins2", number: "INS-000010", previousId: "ins1", round: 2 }),
      ins({ id: "ins3", number: "INS-000011", previousId: "ins2", round: 3, status: "passed" }),
    ];
    expect(reins(chain)).toHaveLength(0);
  });
  it("a later round that failed again into rework moves the item to that round", () => {
    expect(reins([failed(), failed({ id: "ins2", number: "INS-000010", previousId: "ins1", round: 2 })]).map((i) => i.recordId)).toEqual(["ins2"]);
  });
  it("sent back to the supplier needs no re-inspection", () => {
    expect(reins([failed({ outcome: "send-back" })])).toHaveLength(0);
  });
  it("a failed inspection with no outcome, or a passed one, has no item", () => {
    expect(reins([failed({ outcome: undefined })])).toHaveLength(0);
    expect(reins([ins({ status: "passed" })])).toHaveLength(0);
  });
  it("a later round of another inspection does not clear this one", () => {
    expect(reins([failed(), ins({ id: "ins2", number: "INS-000010", previousId: "ins-other", status: "passed" })])).toHaveLength(1);
  });
  it("two active qc users get one each; inactive qc users none", () => {
    const items = reins([failed()], [...users, qc2, { id: "u-q3", name: "Off", role: "qc", status: "inactive" }]);
    expect(items.map((i) => i.ownerId).sort()).toEqual(["u-q", "u-q2"]);
  });
});

describe("who sees the Making items, and what they read (AC 5)", () => {
  const everything = () =>
    build({
      users: [...users, qc2],
      pos: [po("u-s2")],
      techPacks: [pack()],
      productionOrders: [order({}, { cut: "2026-12-12" })],
      inspections: [ins({ id: "ins7", number: "INS-000007" }), failed(), ins({ id: "ins5", number: "INS-000005", previousId: "ins1", round: 2, plannedOn: "2026-12-15" })],
    });
  it("the founder and the auditor see every Making item", () => {
    const all = making(everything());
    expect(all).toHaveLength(1 + 1 + 2 + 2);
    expect(making(itemsFor(everything(), founder))).toHaveLength(all.length);
    expect(making(itemsFor(everything(), auditor))).toHaveLength(all.length);
  });
  it("others see only their own", () => {
    const items = everything();
    expect(making(itemsFor(items, qc)).map((i) => i.kind).sort()).toEqual(["inspection-due", "reinspection-needed"]);
    expect(making(itemsFor(items, qc2)).map((i) => i.kind).sort()).toEqual(["inspection-due", "reinspection-needed"]);
    expect(making(itemsFor(items, src2)).map((i) => i.kind)).toEqual(["production-late"]);
    expect(making(itemsFor(items, src))).toHaveLength(0);
    expect(making(itemsFor(items, designer))).toHaveLength(0);
  });
  it("no title, detail or body reads an id, undefined or NaN", () => {
    for (const i of making(everything())) {
      const text = [i.title, i.detail, i.body, i.deadline, i.pill].join(" | ");
      expect(text, i.id).not.toMatch(/\bloc-|\bsup-|\bsty-|\bpo1\b|\bprd1\b|\bins\d|undefined|NaN/);
    }
  });
  it("every record link and action resolves to a /making record page", () => {
    for (const i of making(everything())) {
      expect(i.recordHref, i.id).toMatch(/^\/making\/(tech-packs|production-orders|inspections)\/view\?id=[\w-]+$/);
      for (const a of i.actions) if (a.href) expect(a.href, i.id).toBe(i.recordHref);
    }
  });
  it("item ids are unique", () => {
    const ids = making(everything()).map((i) => i.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
  it("no Making data at all gives no Making items and does not crash", () => {
    expect(making(build({}))).toHaveLength(0);
    expect(making(build({ techPacks: [], productionOrders: [], inspections: [] }))).toHaveLength(0);
  });
});
