// S-G.20 edges: what the audit trail writes, the 2,000-line cap, who wrote it, what is never audited, and the query.
import { ValidationError } from "@enzi/domain";
import { z } from "zod";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { poRepo } from "@/src/modules/buying/purchase-orders/data";
import { messageRepo } from "@/src/modules/selling/messages/data";
import { ledgerRepo } from "@/src/modules/stock/ledger/data";
import { activityRepo } from "./activity";
import { queryAudit, readAudit } from "./audit";
import { AUDIT_KEY, createLocalRepository, resetAll, type AuditRow } from "./local-store";
import { SESSION_KEY } from "./session";

const Schema = z.object({
  id: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
  name: z.string(),
  note: z.string().optional(),
  lines: z.array(z.object({ rate: z.number() })).optional(),
});
type Row = z.infer<typeof Schema>;
const repo = createLocalRepository<Row>({ name: "edge-things", schema: Schema, seed: [{ id: "a", name: "Alpha", lines: [{ rate: 10 }] }], version: 1 });
const other = createLocalRepository<Row>({ name: "edge-others", schema: Schema, seed: [{ id: "o", name: "Omega" }], version: 1 });

const raw = () => localStorage.getItem(AUDIT_KEY);
const line = (i: number, over: Partial<AuditRow> = {}) =>
  JSON.stringify({ id: `r${i}`, at: "2026-01-01T00:00:00.000Z", by: "system", store: "old", recordId: "x", action: "update", changes: [{ field: "n", before: i, after: i + 1 }], ...over });

beforeEach(() => resetAll());
afterEach(() => vi.restoreAllMocks());

describe("what is written", () => {
  it("a create has every field with before empty, and no createdAt/updatedAt", async () => {
    const r = await repo.create({ name: "Beta", note: "n" });
    const [row] = readAudit();
    expect(row).toMatchObject({ store: "edge-things", recordId: r.id, action: "create", by: "system" });
    expect(row.id).toEqual(expect.any(String));
    expect(Number.isNaN(Date.parse(row.at))).toBe(false);
    expect(row.changes.map((c) => c.field).sort()).toEqual(["id", "name", "note"]);
    for (const c of row.changes) expect(c.before).toBeUndefined();
    expect(row.changes.find((c) => c.field === "name")?.after).toBe("Beta");
  });

  it("an update of one field writes exactly that field", async () => {
    await repo.update("a", { name: "Alpha 2" });
    const rows = readAudit();
    expect(rows).toHaveLength(1);
    expect(rows[0].changes).toEqual([{ field: "name", before: "Alpha", after: "Alpha 2" }]);
  });

  it("nested lines are recorded as whole JSON values", async () => {
    await repo.update("a", { lines: [{ rate: 10 }, { rate: 11.5 }] });
    expect(readAudit()[0].changes).toEqual([{ field: "lines", before: [{ rate: 10 }], after: [{ rate: 10 }, { rate: 11.5 }] }]);
  });

  it("a remove records every field as before, after empty", async () => {
    await repo.remove("a");
    const [row] = readAudit();
    expect(row.action).toBe("remove");
    expect(row.recordId).toBe("a");
    expect(row.changes.map((c) => c.field).sort()).toEqual(["id", "lines", "name"]);
    for (const c of row.changes) expect(c.after).toBeUndefined();
  });

  it("updating a field to the same value writes nothing (also for an equal nested array)", async () => {
    await repo.update("a", { name: "Alpha" });
    await repo.update("a", { lines: [{ rate: 10 }] });
    await repo.update("a", {});
    expect(raw()).toBeNull();
  });

  it("undefined → value and value → undefined are both recorded", async () => {
    await repo.update("a", { note: "first" });
    await repo.update("a", { note: undefined });
    const rows = readAudit();
    expect(rows).toHaveLength(2);
    expect(rows[0].changes).toEqual([{ field: "note", after: "first" }]);
    expect(rows[1].changes).toEqual([{ field: "note", before: "first" }]);
  });

  it("a very long value is stored whole", async () => {
    const long = "x".repeat(20_000);
    await repo.update("a", { name: long });
    expect(readAudit()[0].changes[0].after).toBe(long);
  });

  it("unicode, emoji, newlines, quotes and backslashes do not split or break a row", async () => {
    const nasty = 'line1\nline2\r\n"quoted" \\back\\slash ₹ 你好 👩‍👩‍👧    \t end';
    await repo.update("a", { name: nasty });
    await repo.update("a", { note: "after" });
    expect(raw()!.split("\n")).toHaveLength(2);
    const rows = readAudit();
    expect(rows).toHaveLength(2);
    expect(rows[0].changes[0].after).toBe(nasty);
    expect(rows[1].changes[0].after).toBe("after");
  });

  it("a failed create, duplicate id, update of a missing record or remove of a missing record writes nothing", async () => {
    await expect(repo.create({ name: 5 } as never)).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.createWithId("a", { name: "dup" })).rejects.toBeInstanceOf(ValidationError);
    await expect(repo.update("missing", { name: "x" })).rejects.toThrow();
    await repo.remove("missing");
    expect(raw()).toBeNull();
  });

  it("a full disk on the audit write is swallowed and the record is still saved", async () => {
    const real = Storage.prototype.setItem;
    vi.spyOn(Storage.prototype, "setItem").mockImplementation(function (this: Storage, k: string, v: string) {
      if (k === AUDIT_KEY) throw new DOMException("full", "QuotaExceededError");
      return real.call(this, k, v);
    });
    await expect(repo.update("a", { name: "Saved" })).resolves.toMatchObject({ name: "Saved" });
    expect((await repo.get("a"))?.name).toBe("Saved");
    expect(raw()).toBeNull();
  });
});

describe("the cap", () => {
  it("exactly 2,000 rows are all kept", async () => {
    localStorage.setItem(AUDIT_KEY, Array.from({ length: 1999 }, (_, i) => line(i)).join("\n"));
    await repo.update("a", { name: "x" });
    const rows = readAudit();
    expect(rows).toHaveLength(2000);
    expect(rows[0].id).toBe("r0");
  });

  it("the 2,001st row drops only the oldest", async () => {
    localStorage.setItem(AUDIT_KEY, Array.from({ length: 2000 }, (_, i) => line(i)).join("\n"));
    await repo.update("a", { name: "x" });
    const rows = readAudit();
    expect(rows).toHaveLength(2000);
    expect(rows[0].id).toBe("r1");
    expect(rows[1998].id).toBe("r1999");
    expect(rows[1999].store).toBe("edge-things");
  });

  it("2,100 appends stay at 2,000 rows and finish quickly", async () => {
    const t0 = performance.now();
    for (let i = 0; i < 2100; i += 1) await repo.update("a", { name: `n${i}` });
    const ms = performance.now() - t0;
    const rows = readAudit();
    expect(rows).toHaveLength(2000);
    expect(rows[0].changes[0].after).toBe("n100");
    expect(rows[1999].changes[0].after).toBe("n2099");
    expect(ms).toBeLessThan(20_000);
  }, 30_000);
});

describe("who wrote it", () => {
  it("signed out → system; a user switched mid-session is credited per row", async () => {
    await repo.update("a", { name: "1" });
    localStorage.setItem(SESSION_KEY, "usr-farah");
    await repo.update("a", { name: "2" });
    localStorage.setItem(SESSION_KEY, "usr-anil");
    await repo.update("a", { name: "3" });
    localStorage.removeItem(SESSION_KEY);
    await repo.update("a", { name: "4" });
    expect(readAudit().map((r) => r.by)).toEqual(["system", "usr-farah", "usr-anil", "system"]);
  });
});

describe("never audited", () => {
  it("seeding and reading (list, get, search, paging) write nothing", async () => {
    await repo.list({ search: "alp", page: 2, pageSize: 1 });
    await repo.get("a");
    await poRepo.list({ pageSize: 5 });
    await ledgerRepo.list({ pageSize: 5 });
    readAudit();
    queryAudit({ store: "x" });
    expect(raw()).toBeNull();
  });

  it("the activity log is not audited", async () => {
    const a = await activityRepo.create({ recordType: "po", recordId: "p", by: "u", text: "t", at: "2026-01-01T00:00:00.000Z" } as never);
    await activityRepo.remove(a.id);
    expect(raw()).toBeNull();
  });

  it("the outbox (messages store) is not audited", async () => {
    await messageRepo.create({
      at: "2026-01-01T00:00:00.000Z", customerId: "c", channel: "email", event: "shipped", text: "hi", refType: "so", refId: "s", status: "demo – not sent",
    } as never);
    expect(raw()).toBeNull();
  });
});

describe("reset", () => {
  it("demo reset clears the trail, and the next change starts a fresh one", async () => {
    await repo.update("a", { name: "x" });
    resetAll();
    expect(raw()).toBeNull();
    await repo.update("a", { name: "y" });
    expect(readAudit()).toHaveLength(1);
  });
});

describe("malformed storage", () => {
  it("a corrupt, empty or truncated line is skipped, not a crash", () => {
    localStorage.setItem(AUDIT_KEY, [line(1), "{not json", "", line(2), '{"id":"r3"'].join("\n"));
    expect(readAudit().map((r) => r.id)).toEqual(["r1", "r2"]);
    expect(() => queryAudit()).not.toThrow();
  });

  it("an append after corrupt storage keeps the good rows", async () => {
    localStorage.setItem(AUDIT_KEY, "garbage");
    await repo.update("a", { name: "x" });
    expect(readAudit()).toHaveLength(1);
  });

  it("no storage at all reads as empty", () => {
    expect(readAudit()).toEqual([]);
    expect(queryAudit()).toEqual({ items: [], total: 0, stores: [] });
  });
});

describe("queryAudit filters", () => {
  const put = (rows: string[]) => localStorage.setItem(AUDIT_KEY, rows.join("\n"));

  it("by store and by user, newest first, with every store listed sorted", () => {
    put([line(1, { store: "b", by: "u1" }), line(2, { store: "a", by: "u2" }), line(3, { store: "b", by: "u2" })]);
    expect(queryAudit({ store: "b" }).items.map((r) => r.id)).toEqual(["r3", "r1"]);
    expect(queryAudit({ by: "u2" }).items.map((r) => r.id)).toEqual(["r3", "r2"]);
    expect(queryAudit({ store: "b", by: "u2" }).items.map((r) => r.id)).toEqual(["r3"]);
    expect(queryAudit({ store: "b" }).stores).toEqual(["a", "b"]);
  });

  it("dates are local (IST): 00:30 IST belongs to the new day, 23:59 IST to the old", () => {
    put([line(1, { at: "2026-03-09T18:29:00.000Z" }), line(2, { at: "2026-03-09T19:00:00.000Z" })]);
    expect(queryAudit({ from: "2026-03-10" }).items.map((r) => r.id)).toEqual(["r2"]);
    expect(queryAudit({ to: "2026-03-09" }).items.map((r) => r.id)).toEqual(["r1"]);
    expect(queryAudit({ from: "2026-03-10", to: "2026-03-10" }).total).toBe(1);
    expect(queryAudit({ from: "2026-03-09", to: "2026-03-10" }).total).toBe(2);
    expect(queryAudit({ from: "2026-03-11", to: "2026-03-08" }).total).toBe(0);
  });

  it("paging: 26 rows → page 1 has 25, page 2 has the oldest one, page 3 is empty", () => {
    put(Array.from({ length: 26 }, (_, i) => line(i)));
    const p1 = queryAudit({ page: 1, pageSize: 25 });
    expect(p1.items).toHaveLength(25);
    expect(p1.items[0].id).toBe("r25");
    expect(p1.total).toBe(26);
    expect(queryAudit({ page: 2, pageSize: 25 }).items.map((r) => r.id)).toEqual(["r0"]);
    expect(queryAudit({ page: 3, pageSize: 25 }).items).toEqual([]);
  });

  it("exactly 25 rows fit one page", () => {
    put(Array.from({ length: 25 }, (_, i) => line(i)));
    expect(queryAudit({ page: 1, pageSize: 25 }).items).toHaveLength(25);
    expect(queryAudit({ page: 2, pageSize: 25 }).items).toEqual([]);
  });

  it("an empty trail and a filter matching nothing both give total 0", () => {
    expect(queryAudit().total).toBe(0);
    put([line(1)]);
    expect(queryAudit({ by: "nobody" })).toMatchObject({ items: [], total: 0, stores: ["old"] });
  });
});

describe("regression: repositories behave the same", () => {
  it("a PO create and update still save and return the same rows, and are audited", async () => {
    const seed = (await poRepo.list({ pageSize: 1 })).items[0];
    const { id: _id, createdAt: _c, updatedAt: _u, ...rest } = seed;
    const made = await poRepo.create({ ...rest, number: "PO-EDGE-1" } as never);
    expect(await poRepo.get(made.id)).toEqual(made);
    const changed = await poRepo.update(made.id, { number: "PO-EDGE-2" } as never);
    expect(changed.number).toBe("PO-EDGE-2");
    expect(changed.createdAt).toBe(made.createdAt);
    expect(await poRepo.get(made.id)).toEqual(changed);
    expect(readAudit().map((r) => [r.store, r.action])).toEqual([["purchase-orders", "create"], ["purchase-orders", "update"]]);
  });

  it("a ledger append still writes the movements, one create row each", async () => {
    const before = (await ledgerRepo.list({ pageSize: 1_000_000 })).total;
    const mv = { at: "2026-12-10T09:00:00.000Z", skuId: "sku-edge", locationId: "loc-bhiwandi", state: "ready", ownerId: "co-in", qty: 5, kind: "receipt", by: "tester" } as const;
    const written = await ledgerRepo.append([mv, { ...mv, qty: 2 }] as never);
    expect(written).toHaveLength(2);
    expect((await ledgerRepo.list({ pageSize: 1_000_000 })).total).toBe(before + 2);
    expect(readAudit().map((r) => [r.store, r.action, r.recordId])).toEqual(written.map((m) => ["stock-movements", "create", m.id]));
  });

  it("other stores keep their own data: auditing one never touches another's key", async () => {
    await repo.update("a", { name: "x" });
    expect((await other.get("o"))?.name).toBe("Omega");
    expect(localStorage.getItem("enzi:v1:edge-others")).toBeNull();
  });
});
