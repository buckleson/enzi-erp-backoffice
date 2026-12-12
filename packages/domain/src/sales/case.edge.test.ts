// S-G.15 edges: customer service cases (domain).
import { describe, expect, it } from "vitest";
import { ROLES, type Account } from "../access";
import { addDays, addNote, CaseSchema, closeCase, defaultOwner, isOverdue, openCase, type OpenCaseInput } from "./case";

const acct = (id: string, role: Account["role"], status: Account["status"] = "active") => ({ id, name: `${id}-name`, role, status, email: `${id}@x`, password: "p" }) as Account;
const support = acct("usr-s", "support");
const founder = acct("usr-f", "founder");
const base: OpenCaseInput = { customerId: "cus-1", kind: "delivery", summary: "Late parcel", users: [founder, support], existingNumbers: [] };
const AT = "2026-12-11T09:00:00.000Z";

describe("openCase: numbering", () => {
  it("numbers CS-000004 after the 3 seeded cases", () => {
    const r = openCase({ ...base, existingNumbers: ["CS-000001", "CS-000002", "CS-000003"] }, support, "2026-12-11", AT);
    expect(r.ok && r.value.number).toBe("CS-000004");
  });
  it("numbers after the highest even with gaps and unsorted input", () => {
    const r = openCase({ ...base, existingNumbers: ["CS-000009", "CS-000001", "CS-000004"] }, support, "2026-12-11", AT);
    expect(r.ok && r.value.number).toBe("CS-000010");
  });
  it("starts at CS-000001 with no cases and ignores other prefixes", () => {
    expect(openCase(base, support, "2026-12-11", AT)).toMatchObject({ ok: true, value: { number: "CS-000001" } });
    const r = openCase({ ...base, existingNumbers: ["PO-IN-000212", "CS-ABC", "CSX-000050"] }, support, "2026-12-11", AT);
    expect(r.ok && r.value.number).toBe("CS-000001");
  });
  it("the number passes the schema pattern", () => {
    const r = openCase({ ...base, existingNumbers: ["CS-000999"] }, support, "2026-12-11", AT);
    expect(r.ok && /^CS-\d{6}$/.test(r.value.number)).toBe(true);
  });
});

describe("openCase: default owner", () => {
  it("picks the first ACTIVE support user, skipping an inactive one listed first", () => {
    const users = [acct("usr-s0", "support", "inactive"), founder, acct("usr-s1", "support"), acct("usr-s2", "support")];
    expect(defaultOwner(users)).toBe("usr-s1");
    expect(openCase({ ...base, users }, founder, "2026-12-11", AT)).toMatchObject({ ok: true, value: { ownerId: "usr-s1" } });
  });
  it("falls back to the first active founder when no support user is active", () => {
    const users = [acct("usr-f0", "founder", "inactive"), acct("usr-s", "support", "inactive"), acct("usr-f1", "founder"), acct("usr-f2", "founder")];
    expect(defaultOwner(users)).toBe("usr-f1");
  });
  it("ignores other active roles (store, finance) for the default", () => {
    expect(defaultOwner([acct("a", "store"), acct("b", "finance")])).toBeUndefined();
  });
  it("with neither an active support nor founder user, opening is refused (recorded behaviour)", () => {
    const users = [acct("usr-f", "founder", "inactive"), acct("a", "store")];
    expect(openCase({ ...base, users }, support, "2026-12-11", AT)).toEqual({ ok: false, error: "There is nobody to own this case." });
    expect(openCase({ ...base, users: [] }, support, "2026-12-11", AT).ok).toBe(false);
  });
  it("an explicit owner wins over the default", () => {
    expect(openCase({ ...base, ownerId: "usr-f" }, support, "2026-12-11", AT)).toMatchObject({ ok: true, value: { ownerId: "usr-f" } });
  });
  it("an empty explicit owner falls back to the default", () => {
    expect(openCase({ ...base, ownerId: "" }, support, "2026-12-11", AT)).toMatchObject({ ok: true, value: { ownerId: "usr-s" } });
  });
});

describe("openCase: due date", () => {
  it.each([
    ["2026-12-30", "2027-01-01"],
    ["2026-12-31", "2027-01-02"],
    ["2026-01-30", "2026-02-01"],
    ["2026-02-27", "2026-03-01"],
    ["2028-02-28", "2028-03-01"],
    ["2028-02-27", "2028-02-29"],
    ["2026-03-29", "2026-03-31"],
  ])("today %s -> due %s", (today, due) => {
    expect(openCase(base, support, today, AT)).toMatchObject({ ok: true, value: { dueDate: due } });
  });
  it("addDays handles 0 and negative days", () => {
    expect(addDays("2027-01-01", 0)).toBe("2027-01-01");
    expect(addDays("2027-01-01", -1)).toBe("2026-12-31");
  });
  it("an explicit valid due date is kept as given", () => {
    expect(openCase({ ...base, dueDate: "2027-06-30" }, support, "2026-12-11", AT)).toMatchObject({ ok: true, value: { dueDate: "2027-06-30" } });
  });
  it.each(["2026/12/30", "30-12-2026", "2026-12-3", " 2026-12-30"])("refuses a malformed due date %j", (dueDate) => {
    expect(openCase({ ...base, dueDate }, support, "2026-12-11", AT)).toEqual({ ok: false, error: "Pick a due date." });
  });
  it("records openedAt as the given time", () => {
    expect(openCase(base, support, "2026-12-11", AT)).toMatchObject({ ok: true, value: { openedAt: AT, status: "open", notes: [] } });
  });
});

describe("openCase: inputs", () => {
  it("refuses an empty customer", () => {
    expect(openCase({ ...base, customerId: "" }, support, "2026-12-11", AT)).toEqual({ ok: false, error: "Choose the customer." });
  });
  it.each(["", " ", "\t\n  ", " "])("refuses a whitespace-only summary %j", (summary) => {
    expect(openCase({ ...base, summary }, support, "2026-12-11", AT)).toEqual({ ok: false, error: "Say what the case is about." });
  });
  it("omits orderId when empty and keeps it when given", () => {
    const a = openCase({ ...base, orderId: "" }, support, "2026-12-11", AT);
    expect(a.ok && "orderId" in a.value).toBe(false);
    const b = openCase({ ...base, orderId: "ord-1" }, support, "2026-12-11", AT);
    expect(b.ok && b.value.orderId).toBe("ord-1");
  });
  it.each(ROLES.map((r) => r.id))("role %s: only founder and support may open", (role) => {
    const r = openCase(base, acct("u", role), "2026-12-11", AT);
    expect(r.ok).toBe(role === "founder" || role === "support");
  });
  it("frozen inputs are not mutated and still produce a case that parses", () => {
    const input = Object.freeze({ ...base, users: Object.freeze([Object.freeze(founder), Object.freeze(support)]), existingNumbers: Object.freeze(["CS-000002"]) });
    const r = openCase(input, Object.freeze(support), "2026-12-11", AT);
    expect(r.ok).toBe(true);
    if (r.ok) expect(CaseSchema.safeParse({ ...r.value, id: "c1", createdAt: AT, updatedAt: AT }).success).toBe(true);
    expect(input.existingNumbers).toEqual(["CS-000002"]);
  });
});

describe("addNote", () => {
  const open = { status: "open" as const, notes: [{ at: "t0", by: "x", text: "first" }] };
  it("appends at the end without mutating the old notes, using the user's name", () => {
    const frozen = Object.freeze({ ...open, notes: Object.freeze([...open.notes]) });
    const r = addNote(frozen as never, "  second  ", support, "t1");
    expect(r).toEqual({ ok: true, value: { notes: [open.notes[0], { at: "t1", by: "usr-s-name", text: "second" }] } });
    expect(frozen.notes).toHaveLength(1);
  });
  it.each(["", "   ", "\n\t"])("refuses a whitespace note %j", (t) => {
    expect(addNote(open, t, support)).toEqual({ ok: false, error: "Write the note first." });
  });
  it("refuses a note on a closed case (recorded behaviour), even a blank one says closed first", () => {
    expect(addNote({ ...open, status: "closed" }, "late note", founder)).toEqual({ ok: false, error: "This case is closed." });
    expect(addNote({ ...open, status: "closed" }, "  ", founder)).toEqual({ ok: false, error: "This case is closed." });
  });
  it.each(ROLES.map((r) => r.id))("role %s: only founder and support may add a note", (role) => {
    expect(addNote(open, "x", acct("u", role)).ok).toBe(role === "founder" || role === "support");
  });
});

describe("closeCase", () => {
  it.each(["", "  ", "\n"])("refuses a whitespace resolution %j", (res) => {
    expect(closeCase({ status: "open" }, res, support)).toEqual({ ok: false, error: "Say how the case was resolved." });
  });
  it("trims the resolution and stamps closedAt", () => {
    expect(closeCase({ status: "open" }, "\n Refunded \t", support, "t9")).toEqual({ ok: true, value: { status: "closed", resolution: "Refunded", closedAt: "t9" } });
  });
  it("closing twice is refused", () => {
    const first = closeCase({ status: "open" }, "Done", support, "t1");
    expect(first.ok).toBe(true);
    if (first.ok) expect(closeCase(first.value, "Again", support, "t2")).toEqual({ ok: false, error: "This case is already closed." });
  });
  it.each(ROLES.map((r) => r.id))("role %s: only founder and support may close", (role) => {
    expect(closeCase({ status: "open" }, "x", acct("u", role)).ok).toBe(role === "founder" || role === "support");
  });
  it("does not mutate a frozen case", () => {
    const c = Object.freeze({ status: "open" as const });
    closeCase(c, "x", support);
    expect(c.status).toBe("open");
  });
});

describe("isOverdue", () => {
  it("is not overdue on the due day, overdue the day after", () => {
    expect(isOverdue({ status: "open", dueDate: "2026-12-31" }, "2026-12-31")).toBe(false);
    expect(isOverdue({ status: "open", dueDate: "2026-12-31" }, "2027-01-01")).toBe(true);
    expect(isOverdue({ status: "open", dueDate: "2026-12-31" }, "2026-12-30")).toBe(false);
  });
  it("is never overdue for a closed case", () => {
    expect(isOverdue({ status: "closed", dueDate: "2000-01-01" }, "2027-01-01")).toBe(false);
  });
});
