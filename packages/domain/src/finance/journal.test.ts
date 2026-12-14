import { describe, expect, it } from "vitest";

import type { Book } from "./books";
import { findBySource, isReversed, nextJournalNumber, reverseJournal, sourceKey, trialBalance, validateJournal, type Journal } from "./journal";

const book: Book = { companyId: "co-in", currency: "INR", fiscalStartMonth: 4, status: "active", settings: [] };
const L = (account: string, debit: number, credit: number) => ({ account, debit, credit });
const j = (over: Partial<Journal> = {}): Journal => ({
  number: "JE-IN-2627-000001",
  companyId: "co-in",
  date: "2026-05-10",
  periodId: "co-in-2026-02",
  source: "manual",
  memo: "m",
  lines: [L("1100", 500, 0), L("4000", 0, 500)],
  by: "u",
  at: "2026-05-10",
  ...over,
});

describe("validateJournal", () => {
  it("accepts a balanced journal", () => expect(validateJournal(j(), book)).toBeUndefined());
  it("refuses bad shapes", () => {
    expect(validateJournal(j({ lines: [L("1100", 5, 0)] }), book)).toMatch(/two lines/);
    expect(validateJournal(j({ lines: [L("1100", 5, 5), L("4000", 0, 0)] }), book)).toMatch(/not both/);
    expect(validateJournal(j({ lines: [L("1100", 0, 0), L("4000", 0, 0)] }), book)).toMatch(/needs a debit/);
    expect(validateJournal(j({ lines: [L("1100", -5, 0), L("4000", 0, -5)] }), book)).toMatch(/above zero/);
    expect(validateJournal(j({ lines: [L("1100", 5.5, 0), L("4000", 0, 5.5)] }), book)).toMatch(/whole/);
    expect(validateJournal(j({ lines: [L("9999", 5, 0), L("4000", 0, 5)] }), book)).toMatch(/not in the chart/);
    expect(validateJournal(j({ lines: [L("1100", 5, 0), L("4000", 0, 4)] }), book)).toMatch(/not equal/);
    expect(validateJournal(j(), { ...book, status: "draft" })).toMatch(/not set up/);
  });
});

describe("nextJournalNumber", () => {
  it("starts and increments per company and year", () => {
    expect(nextJournalNumber("IN", "2627", [])).toBe("JE-IN-2627-000001");
    expect(nextJournalNumber("IN", "2627", ["JE-IN-2627-000001", "JE-IN-2627-000009", "JE-SG-2627-000050", "JE-IN-2526-000077"])).toBe("JE-IN-2627-000010");
  });
});

describe("reverseJournal", () => {
  it("swaps sides and links", () => {
    const r = reverseJournal(j(), "2026-05-11", "u", " typo ", []);
    expect(r.ok && r.patch.journal.lines).toEqual([L("1100", 0, 500), L("4000", 500, 0)]);
    expect(r.ok && r.patch.journal).toMatchObject({ reversalOf: "JE-IN-2627-000001", memo: "Reversal of JE-IN-2627-000001: typo" });
  });
  it("refuses reversal of reversal, twice, blank reason", () => {
    const orig = j();
    const rev = j({ number: "JE-IN-2627-000002", reversalOf: orig.number });
    expect(isReversed(orig, [orig, rev])).toBe(true);
    expect(reverseJournal(rev, "2026-05-12", "u", "x", [orig, rev]).ok).toBe(false);
    expect(reverseJournal(orig, "2026-05-12", "u", "x", [orig, rev]).ok).toBe(false);
    expect(reverseJournal(orig, "2026-05-12", "u", "  ", [orig]).ok).toBe(false);
  });
});

describe("trialBalance", () => {
  const all = [j(), j({ number: "n2", date: "2026-06-05", lines: [L("5000", 200, 0), L("1100", 0, 200)] })];
  it("opens, moves and closes; totals match", () => {
    const rows = trialBalance(all, { companyId: "co-in", from: "2026-06-01", to: "2026-06-30" });
    expect(rows.find((r) => r.code === "1100")).toMatchObject({ opening: 500, debit: 0, credit: 200, closing: 300 });
    expect(rows.find((r) => r.code === "4000")).toMatchObject({ opening: 500, closing: 500 });
    expect(rows.reduce((s, r) => s + r.debit, 0)).toBe(rows.reduce((s, r) => s + r.credit, 0));
  });
  it("is empty for an empty range or other company", () => {
    expect(trialBalance(all, { companyId: "co-in", from: "2026-07-01", to: "2026-06-01" })).toEqual([]);
    expect(trialBalance(all, { companyId: "co-sg", from: "2026-01-01", to: "2026-12-31" })).toEqual([]);
  });
});

describe("source keys", () => {
  it("builds and finds", () => {
    expect(sourceKey("grn", "7")).toBe("grn:7");
    expect(sourceKey("grn", "7", "accrual")).toBe("grn:7:accrual");
    const p = j({ source: { type: "grn", id: "7", key: "grn:7" } });
    expect(findBySource([j(), p], "grn:7")).toBe(p);
    expect(findBySource([j()], "grn:7")).toBeUndefined();
  });
});
