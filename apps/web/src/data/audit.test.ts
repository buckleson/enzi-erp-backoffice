import { z } from "zod";
import { AUDIT_KEY, createLocalRepository, resetAll } from "./local-store";
import { queryAudit, readAudit } from "./audit";
import { SESSION_KEY } from "./session";
import { messageRepo } from "../modules/selling/messages/data";
import { outboxRepo } from "./outbox";

const Schema = z.object({ id: z.string(), createdAt: z.string(), updatedAt: z.string(), name: z.string(), lines: z.array(z.object({ rate: z.number() })).optional() });
type Row = z.infer<typeof Schema>;
const repo = createLocalRepository<Row>({ name: "things", schema: Schema, seed: [{ id: "a", name: "Alpha", lines: [{ rate: 10 }] }], version: 1 });

beforeEach(() => resetAll());

describe("audit trail", () => {
  it("writes nothing for seeding or reading", async () => {
    await repo.list();
    await repo.get("a");
    expect(localStorage.getItem(AUDIT_KEY)).toBeNull();
  });

  it("records an edit as one row with the changed field, old and new value, and the signed-in user", async () => {
    localStorage.setItem(SESSION_KEY, "usr-sujith");
    await repo.update("a", { lines: [{ rate: 12 }] });
    const rows = readAudit();
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ by: "usr-sujith", store: "things", recordId: "a", action: "update", changes: [{ field: "lines", before: [{ rate: 10 }], after: [{ rate: 12 }] }] });
  });

  it("records create and remove, says 'system' with nobody signed in, and skips an edit that changes nothing", async () => {
    const row = await repo.create({ name: "Beta" });
    await repo.update(row.id, { name: "Beta" });
    await repo.remove(row.id);
    const rows = readAudit();
    expect(rows.map((r) => [r.action, r.by])).toEqual([["create", "system"], ["remove", "system"]]);
    expect(rows[0].changes.map((c) => c.field)).toContain("name");
    expect(rows[0].changes.map((c) => c.field)).not.toContain("updatedAt");
  });

  it("keeps the last 2,000 rows and does not rewrite older rows", async () => {
    const lines = Array.from({ length: 2000 }, (_, i) => JSON.stringify({ id: `r${i}`, at: "2026-01-01T00:00:00.000Z", by: "system", store: "old", recordId: "x", action: "update", changes: [{ field: "n", before: i, after: i + 1 }] }));
    localStorage.setItem(AUDIT_KEY, lines.join("\n"));
    await repo.update("a", { name: "Changed" });
    const rows = readAudit();
    expect(rows).toHaveLength(2000);
    expect(rows[0].id).toBe("r1");
    expect(rows.at(-1)?.store).toBe("things");
  });

  it("does not audit the customer messages or the outbox, which are logs themselves", async () => {
    const at = "2026-01-01T00:00:00.000Z";
    await messageRepo.create({ at, customerId: "c1", channel: "email", event: "shipped", text: "hi", refType: "order", refId: "o1", status: "demo – not sent" });
    await outboxRepo.create({ at, to: { name: "A", email: "a@x.in" }, channel: "email", subject: "s", text: "t", link: "/x", refType: "po", refId: "p1", status: "demo – not sent" });
    expect(readAudit()).toEqual([]);
  });

  it("is cleared by a demo reset", async () => {
    await repo.update("a", { name: "Changed" });
    resetAll();
    expect(readAudit()).toEqual([]);
  });

  it("filters by type, user and local date, newest first, and pages", async () => {
    localStorage.setItem(SESSION_KEY, "usr-sujith");
    await repo.update("a", { name: "One" });
    localStorage.setItem(SESSION_KEY, "usr-aditi");
    await repo.update("a", { name: "Two" });
    expect(queryAudit().items.map((r) => r.changes[0].after)).toEqual(["Two", "One"]);
    expect(queryAudit({ by: "usr-sujith" }).total).toBe(1);
    expect(queryAudit({ store: "nope" }).total).toBe(0);
    expect(queryAudit({ from: "2999-01-01" }).total).toBe(0);
    expect(queryAudit({ pageSize: 1, page: 2 }).items[0].changes[0].after).toBe("One");
  });

  it("uses the same key the session uses", () => expect(SESSION_KEY).toBe("enzi:v1:session"));
});
