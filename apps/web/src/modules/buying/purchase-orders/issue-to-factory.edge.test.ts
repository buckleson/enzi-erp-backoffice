import { balances, isMaterialSku, type NewMovement } from "@enzi/domain/stock/ledger";
import type { Actor } from "@enzi/domain/procurement/purchase-order";
import { beforeEach, describe, expect, it } from "vitest";
import { resetAll } from "@/src/data/local-store";
import pos from "@/src/data/seed/buying/purchase-orders.json";
import materialSeed from "@/src/data/seed/stock/material-movements.json";
import suppliers from "@/src/data/seed/suppliers.json";
import locations from "@/src/data/seed/locations.json";
import { ledgerRepo } from "../../stock/ledger/data";
import { issueToFactory, poRepo } from "./data";

/* Edge cases for S5.10: issueToFactory writes the ledger first, then the order; a refusal writes neither. */

const RELEASED = "po-in-000222"; // sent; components jersey (max 277.2), rib (max 37.8), label (max 1260); no rib anywhere in the seed
const IN_PROGRESS = "po-in-000223";
const RAJESH: Actor = { id: "usr-rajesh", name: "Rajesh Patil", role: "warehouse" };
const KABIR: Actor = { id: "usr-kabir", name: "Kabir Menon", role: "designer" };
const AT = "2026-12-13T05:00:00.000Z";
const FACTORY = "loc-kavya";
const WAREHOUSE = "loc-bhiwandi";

const everything = async () => (await ledgerRepo.list({ pageSize: 1_000_000 })).items;
const ready = async (skuId: string, locationId: string) => balances(await everything(), { skuId, locationId, state: "ready", ownerId: "co-in" }).reduce((s, r) => s + r.qty, 0);
const opening = (skuId: string, locationId: string, qty: number): NewMovement => ({ at: "2026-12-01T09:00:00.000Z", skuId, locationId, state: "ready", ownerId: "co-in", qty, kind: "opening", by: "test" });
const snapshot = async (poId: string) => ({ ledger: (await everything()).length, po: await poRepo.get(poId) });
const issue = (lines: { materialId: string; qty: number }[], over: Partial<Parameters<typeof issueToFactory>[0]> = {}) =>
  issueToFactory({ poId: RELEASED, lines, fromLocationId: WAREHOUSE, factoryLocationId: FACTORY, user: RAJESH, at: AT, note: "", ...over });

beforeEach(() => resetAll());

describe("edge: issueToFactory refuses and writes nothing (AC1)", () => {
  it("more than the ready stock at the from place: the ledger refuses, ledger count and order unchanged", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-rib-ember", qty: 10 }])).rejects.toThrow(/Not enough stock/);
    expect(await snapshot(RELEASED)).toEqual(before);
  });

  it("the refusal is a plain Error message, not a ValidationError object", async () => {
    const err = await issue([{ materialId: "mat-rib-ember", qty: 10 }]).catch((e: unknown) => e);
    expect(err).toBeInstanceOf(Error);
    expect((err as Error).constructor).toBe(Error);
    expect((err as Error).message).toMatch(/mat-rib-ember at loc-bhiwandi/);
  });

  it("one line short in a two-line issue refuses the whole issue (no half-written batch)", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-lbl-wov-main", qty: 100 }, { materialId: "mat-rib-ember", qty: 1 }])).rejects.toThrow();
    expect(await snapshot(RELEASED)).toEqual(before);
    expect(await ready("mat-lbl-wov-main", WAREHOUSE)).toBe(1500);
  });

  it("exactly the ready stock is accepted; 0.001 more after that is refused", async () => {
    await ledgerRepo.append([opening("mat-rib-ember", WAREHOUSE, 15)]);
    const po = await issue([{ materialId: "mat-rib-ember", qty: 15 }]);
    expect(po.issues?.[0].lines).toEqual([{ materialId: "mat-rib-ember", qty: 15 }]);
    expect(await ready("mat-rib-ember", WAREHOUSE)).toBe(0);
    expect(await ready("mat-rib-ember", FACTORY)).toBe(15);
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-rib-ember", qty: 0.001 }])).rejects.toThrow(/Not enough stock/);
    expect(await snapshot(RELEASED)).toEqual(before);
  });

  it("writes a transfer-out of ready at the from place and a ready transfer-in at the factory, tied to the order, at the issue time", async () => {
    const before = (await everything()).length;
    const po = await issue([{ materialId: "mat-jer-ember", qty: 12.5 }], { note: "lot 1" });
    const all = await everything();
    expect(all.length).toBe(before + 2);
    const mine = all.filter((m) => m.refId === RELEASED && m.refType === "work-order");
    expect(mine.map((m) => [m.kind, m.locationId, m.state, m.qty, m.at, m.ownerId, m.by])).toEqual([
      ["transfer-out", WAREHOUSE, "ready", -12.5, AT, "co-in", "Rajesh Patil"],
      ["transfer-in", FACTORY, "ready", 12.5, AT, "co-in", "Rajesh Patil"],
    ]);
    expect(po.issues?.[0]).toMatchObject({ at: AT, by: "Rajesh Patil", note: "lot 1" });
  });

  it("a supplier with no stock place: plain message, nothing written", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-jer-ember", qty: 1 }], { factoryLocationId: undefined })).rejects.toThrow("The factory has no stock place, so materials cannot be issued to it");
    await expect(issue([{ materialId: "mat-jer-ember", qty: 1 }], { factoryLocationId: "  " })).rejects.toThrow(/no stock place/);
    expect(await snapshot(RELEASED)).toEqual(before);
  });

  it("from place = the factory's own place is refused, nothing written", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-jer-ember", qty: 1 }], { fromLocationId: FACTORY })).rejects.toThrow("Issue from a place other than the factory's own");
    expect(await snapshot(RELEASED)).toEqual(before);
  });

  it("no from place chosen (empty) is refused, nothing written", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-jer-ember", qty: 1 }], { fromLocationId: "" })).rejects.toThrow("Choose the place the materials are issued from");
    expect(await snapshot(RELEASED)).toEqual(before);
  });

  it("an order that is gone is refused, nothing written", async () => {
    const before = (await everything()).length;
    await expect(issue([{ materialId: "mat-jer-ember", qty: 1 }], { poId: "po-in-999999" })).rejects.toThrow("That order is no longer there");
    expect((await everything()).length).toBe(before);
  });

  it("empty lines and zero / negative / NaN quantities are refused, nothing written", async () => {
    const before = await snapshot(RELEASED);
    for (const lines of [[], [{ materialId: "mat-jer-ember", qty: 0 }], [{ materialId: "mat-jer-ember", qty: -1 }], [{ materialId: "mat-jer-ember", qty: Number.NaN }]]) {
      await expect(issue(lines)).rejects.toThrow("Enter a quantity to issue");
    }
    expect(await snapshot(RELEASED)).toEqual(before);
  });
});

describe("edge: PO status rules of issueMaterials still hold (AC1)", () => {
  it("a sent order moves to materials-issued; an in-production one stays", async () => {
    expect((await issue([{ materialId: "mat-jer-ember", qty: 1 }])).status).toBe("materials-issued");
    expect((await issue([{ materialId: "mat-try-charcoal", qty: 1 }], { poId: IN_PROGRESS })).status).toBe("in-production");
  });

  it.each(["draft", "pending-approval", "received", "closed", "cancelled"] as const)("a %s order is refused before the ledger is touched", async (status) => {
    await poRepo.update(RELEASED, { status });
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-jer-ember", qty: 1 }])).rejects.toThrow("Cannot issue materials for PO-IN-000222");
    expect(await snapshot(RELEASED)).toEqual(before);
  });

  it("a user who may not post receipts is refused, nothing written", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-jer-ember", qty: 1 }], { user: KABIR })).rejects.toThrow(/Cannot issue materials/);
    expect(await snapshot(RELEASED)).toEqual(before);
  });

  it("required + 5% is the limit (277.2 ok, 277.21 refused) and the over-issue refusal writes nothing", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-jer-ember", qty: 277.21 }])).rejects.toThrow(/5% allowed/);
    expect(await snapshot(RELEASED)).toEqual(before);
    await issue([{ materialId: "mat-jer-ember", qty: 277.2 }]);
    expect((await everything()).length).toBe(before.ledger + 2);
  });

  it("a material not on the work order is refused, nothing written", async () => {
    const before = await snapshot(RELEASED);
    await expect(issue([{ materialId: "mat-try-charcoal", qty: 1 }])).rejects.toThrow("That material is not on this work order");
    expect(await snapshot(RELEASED)).toEqual(before);
  });
});

describe("edge: one issue at a time (AC1)", () => {
  it("two concurrent calls with stock for only one: exactly one succeeds and only its movements are written", async () => {
    await ledgerRepo.append([opening("mat-rib-ember", WAREHOUSE, 15)]);
    const before = (await everything()).length;
    // 10 + 10 stays under the 37.8 order limit, so only the ledger can refuse the second.
    const results = await Promise.allSettled([issue([{ materialId: "mat-rib-ember", qty: 10 }]), issue([{ materialId: "mat-rib-ember", qty: 10 }])]);
    expect(results.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    const failed = results.find((r) => r.status === "rejected");
    expect(failed && failed.status === "rejected" ? String(failed.reason) : "").toMatch(/Not enough stock/);
    expect((await everything()).length).toBe(before + 2);
    expect((await poRepo.get(RELEASED))!.issues).toHaveLength(1);
    expect(await ready("mat-rib-ember", WAREHOUSE)).toBe(5);
    expect(await ready("mat-rib-ember", FACTORY)).toBe(10);
  });

  it("two concurrent calls each taking all the stock: one wins and the ledger never goes negative", async () => {
    await ledgerRepo.append([opening("mat-rib-ember", WAREHOUSE, 15)]);
    const [a, b] = await Promise.allSettled([issue([{ materialId: "mat-rib-ember", qty: 15 }]), issue([{ materialId: "mat-rib-ember", qty: 15 }])]);
    expect([a.status, b.status].sort()).toEqual(["fulfilled", "rejected"]);
    expect(balances(await everything()).some((r) => r.negative)).toBe(false);
  });

  it("a refused issue does not block the next one", async () => {
    await expect(issue([{ materialId: "mat-rib-ember", qty: 10 }])).rejects.toThrow();
    await expect(issue([{ materialId: "mat-jer-ember", qty: 5 }])).resolves.toMatchObject({ status: "materials-issued" });
  });
});

/* ---------------- seed (AC3) ---------------- */

type Row = { id: string; at: string; skuId: string; locationId: string; state: string; ownerId: string; qty: number; kind: string; refType?: string; refId?: string };
type SeedPo = { id: string; number: string; companyId: string; supplierId: string; kind?: string; issues?: { at: string; lines: { materialId: string; qty: number }[] }[] };
const ROWS = materialSeed as Row[];
const ISSUED = (pos as SeedPo[]).filter((p) => p.kind === "job-work" && (p.issues?.length ?? 0) > 0);

describe("edge: material seed matches the orders' issue records", () => {
  it("covers PO-IN-000223, 224 and 225", () => {
    expect(ISSUED.map((p) => p.number).sort()).toEqual(["PO-IN-000223", "PO-IN-000224", "PO-IN-000225"]);
  });

  it("every issue line has a transfer-out at Bhiwandi and a ready transfer-in at the factory with the same quantity AND date", () => {
    for (const po of ISSUED) {
      const factory = suppliers.find((s) => s.id === po.supplierId)?.locationId;
      expect(factory, po.supplierId).toBe(FACTORY);
      for (const i of po.issues!) {
        for (const l of i.lines) {
          const tag = `${po.number} ${l.materialId} ${i.at}`;
          const pair = ROWS.filter((r) => r.refId === po.id && r.skuId === l.materialId && r.at === i.at);
          expect(pair.map((r) => [r.kind, r.locationId, r.state, r.qty, r.ownerId, r.refType]), tag).toEqual([
            ["transfer-out", WAREHOUSE, "ready", -l.qty, po.companyId, "work-order"],
            ["transfer-in", factory, "ready", l.qty, po.companyId, "work-order"],
          ]);
        }
      }
    }
  });

  it("has no transfer rows beyond the issue lines (16 rows = openings + 2 per issue line)", () => {
    const lines = ISSUED.flatMap((p) => p.issues!.flatMap((i) => i.lines));
    const transfers = ROWS.filter((r) => r.kind !== "opening");
    expect(transfers).toHaveLength(2 * lines.length);
    expect(ROWS).toHaveLength(16);
  });

  it("openings are ready stock at Bhiwandi only, owned by co-in, dated before the first issue, one per material", () => {
    const openings = ROWS.filter((r) => r.kind === "opening");
    expect(openings.length).toBeGreaterThan(0);
    const first = ROWS.filter((r) => r.kind !== "opening").map((r) => r.at).sort()[0];
    for (const o of openings) {
      expect([o.locationId, o.state, o.ownerId], o.id).toEqual([WAREHOUSE, "ready", "co-in"]);
      expect(o.qty).toBeGreaterThan(0);
      expect(o.at < first, o.id).toBe(true);
    }
    expect(new Set(openings.map((o) => o.skuId)).size).toBe(openings.length);
  });

  it("only material SKUs, unique ids, and every place is a known location", () => {
    expect(ROWS.every((r) => isMaterialSku(r.skuId))).toBe(true);
    expect(new Set(ROWS.map((r) => r.id)).size).toBe(ROWS.length);
    const known = new Set(locations.map((l) => l.id));
    for (const r of ROWS) expect(known.has(r.locationId), r.locationId).toBe(true);
  });

  it("the seeded ledger holds the material rows (registered in the repo)", async () => {
    const ids = new Set((await everything()).map((m) => m.id));
    for (const r of ROWS) expect(ids.has(r.id), r.id).toBe(true);
  });

  it("every factory supplier's locationId is a factory location; suppliers without one stay without", () => {
    for (const s of suppliers as { id: string; locationId?: string }[]) {
      if (s.locationId === undefined) continue;
      expect(locations.find((l) => l.id === s.locationId)?.kind, s.id).toBe("factory");
    }
    expect((suppliers as { id: string; locationId?: string }[]).find((s) => s.id === "sup-shree")?.locationId).toBeUndefined();
  });
});
