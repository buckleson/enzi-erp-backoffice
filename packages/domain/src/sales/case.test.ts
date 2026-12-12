import { describe, expect, it } from "vitest";
import type { Account } from "../access";
import { addDays, addNote, closeCase, defaultOwner, isOverdue, openCase } from "./case";

const acct = (id: string, role: Account["role"], status: Account["status"] = "active") => ({ id, name: id, role, status, email: `${id}@x`, password: "p" }) as Account;
const support = acct("usr-s", "support");
const founder = acct("usr-f", "founder");
const users = [founder, support];
const base = { customerId: "cus-1", kind: "delivery" as const, summary: "  Late parcel ", users, existingNumbers: ["CS-000004"] };

describe("cases", () => {
  it("opens with the support owner, due in 2 days, numbered after the last", () => {
    const r = openCase(base, founder, "2026-12-30");
    expect(r).toMatchObject({ ok: true, value: { number: "CS-000005", ownerId: "usr-s", dueDate: "2027-01-01", status: "open", summary: "Late parcel", notes: [] } });
  });
  it("falls back to the founder when no active support user exists", () => {
    expect(defaultOwner([founder, acct("usr-s", "support", "inactive")])).toBe("usr-f");
    expect(defaultOwner([acct("usr-s", "support", "inactive")])).toBeUndefined();
  });
  it("refuses an empty summary, a bad due date and anyone but founder or support", () => {
    expect(openCase({ ...base, summary: "  " }, founder, "2026-12-01").ok).toBe(false);
    expect(openCase({ ...base, dueDate: "tomorrow" }, founder, "2026-12-01").ok).toBe(false);
    expect(openCase(base, acct("usr-a", "auditor"), "2026-12-01").ok).toBe(false);
  });
  it("refuses an unknown or inactive owner", () => {
    expect(openCase({ ...base, ownerId: "nobody" }, founder, "2026-12-01")).toEqual({ ok: false, error: "Choose an active owner." });
    expect(openCase({ ...base, ownerId: "usr-x", users: [acct("usr-x", "support", "inactive")] }, founder, "2026-12-01").ok).toBe(false);
    expect(openCase({ ...base, ownerId: "usr-f" }, founder, "2026-12-01").ok).toBe(true);
  });
  it("adds trimmed notes and refuses empty ones", () => {
    const c = { status: "open" as const, notes: [] };
    expect(addNote(c, " hi ", support, "t")).toEqual({ ok: true, value: { notes: [{ at: "t", by: "usr-s", text: "hi" }] } });
    expect(addNote(c, "  ", support).ok).toBe(false);
    expect(addNote({ ...c, status: "closed" }, "x", support).ok).toBe(false);
  });
  it("closes only with a resolution, once", () => {
    expect(closeCase({ status: "open" }, "  ", support).ok).toBe(false);
    expect(closeCase({ status: "open" }, " Refunded ", support, "t")).toEqual({ ok: true, value: { status: "closed", resolution: "Refunded", closedAt: "t" } });
    expect(closeCase({ status: "closed" }, "x", support).ok).toBe(false);
  });
  it("is overdue only when open and past due", () => {
    expect(isOverdue({ status: "open", dueDate: "2026-12-10" }, "2026-12-11")).toBe(true);
    expect(isOverdue({ status: "open", dueDate: "2026-12-11" }, "2026-12-11")).toBe(false);
    expect(isOverdue({ status: "closed", dueDate: "2026-12-01" }, "2026-12-11")).toBe(false);
    expect(addDays("2026-02-27", 2)).toBe("2026-03-01");
  });
});
