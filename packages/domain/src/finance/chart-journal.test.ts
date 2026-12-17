import { describe, expect, it } from "vitest";

import type { Book, ChartAccount } from "./books";
import { STARTER_CHART } from "./books";
import { JournalSchema, trialBalance, validateJournal, type Journal } from "./journal";
import { balanceSheet, profitAndLoss, storePnl, tagStore } from "./statements";

const book: Book = { companyId: "co-in", currency: "INR", fiscalStartMonth: 4, status: "active", settings: [] };
const L = (account: string, debit: number, credit: number, locationId?: string) => ({ account, debit, credit, ...(locationId ? { locationId } : {}) });
const j = (lines: Journal["lines"], over: Partial<Journal> = {}): Journal => ({
  number: "JE-IN-2627-000001",
  companyId: "co-in",
  date: "2026-05-10",
  periodId: "p",
  source: "manual",
  memo: "m",
  lines,
  by: "u",
  at: "2026-05-10",
  ...over,
});
const range = { companyId: "co-in", from: "2026-04-01", to: "2027-03-31" };
const chart: ChartAccount[] = [
  ...STARTER_CHART,
  { code: "6300", name: "Store running costs", type: "expense", subType: "operating-expense", normal: "debit" },
  { code: "6310", name: "Store rent", type: "expense", subType: "operating-expense", normal: "debit", parentCode: "6300" },
  { code: "6320", name: "Old rent", type: "expense", subType: "operating-expense", normal: "debit", status: "retired" },
];

describe("validateJournal on a live chart", () => {
  it("old lines parse without locationId", () => {
    expect(JournalSchema.safeParse(j([L("1100", 5, 0), L("4000", 0, 5)])).success).toBe(true);
  });
  it("lists every bad line", () => {
    const msg = validateJournal({ lines: [L("9998", 5, 0), L("9999", 0, 5)] }, book, chart);
    expect(msg).toBe("Line 1: account 9998 is not in the chart. Line 2: account 9999 is not in the chart.");
  });
  it("refuses retired (not on reversal), headings, unknown stores", () => {
    expect(validateJournal({ lines: [L("6320", 5, 0), L("1100", 0, 5)] }, book, chart)).toBe("Line 1: 6320 Old rent is retired.");
    expect(validateJournal({ lines: [L("6320", 5, 0), L("1100", 0, 5)], reversalOf: "x" }, book, chart)).toBeUndefined();
    expect(validateJournal({ lines: [L("6300", 5, 0), L("1100", 0, 5)] }, book, chart)).toMatch(/Line 1: 6300 Store running costs is a heading; post to one of its accounts\./);
    expect(validateJournal({ lines: [L("6310", 5, 0, "s9"), L("1100", 0, 5)] }, book, chart, ["s1"])).toBe("Line 1: store s9 is not a store.");
    expect(validateJournal({ lines: [L("6310", 5, 0, "s1"), L("1100", 0, 5)] }, book, chart, ["s1"])).toBeUndefined();
  });
});

describe("trial balance and statements on a live chart", () => {
  const js = [j([L("6310", 50, 0, "s1"), L("1100", 0, 50)]), j([L("1100", 100, 0), L("4000", 0, 100)], { number: "2" }), j([L("7777", 3, 0), L("1100", 0, 3)], { number: "3" })];
  it("carries type, sub-type, parent; unknown shown", () => {
    const rows = trialBalance(js, range, chart);
    expect(rows.map((r) => r.code)).toEqual(["1100", "4000", "6310", "7777"]);
    expect(rows.find((r) => r.code === "6310")).toMatchObject({ type: "expense", subType: "operating-expense", parentCode: "6300" });
    expect(rows.find((r) => r.code === "7777")?.name).toBe("Unknown account");
  });
  it("filters by location", () => {
    expect(trialBalance(js, { ...range, locationId: "s1" }, chart).map((r) => r.code)).toEqual(["6310"]);
    expect(trialBalance(js, { ...range, locationId: null }, chart).map((r) => r.code)).toEqual(["1100", "4000", "7777"]);
    expect(trialBalance(js, { ...range, locationId: "none" }, chart)).toEqual([]);
  });
  it("founder expense lands in expenses; no -0 on an empty range", () => {
    expect(profitAndLoss(trialBalance(js, range, chart), chart).expenses).toBe(50);
    const empty = profitAndLoss(trialBalance(js, { ...range, from: "2027-01-01", to: "2026-01-01" }, chart), chart);
    for (const v of Object.values(empty)) expect(Object.is(v, -0)).toBe(false);
  });
  it("balance sheet by type", () => {
    expect(balanceSheet(trialBalance(js, range, chart), 0, chart).assets).toBe(47);
  });
});

describe("storePnl and tagStore", () => {
  const js = [j([L("6310", 50, 0, "s1"), L("1100", 0, 50)]), j([L("1100", 100, 0), L("4000", 0, 100)], { number: "2" }), j([L("6310", 7, 0, "gone"), L("1100", 0, 7)], { number: "3" })];
  it("stores + none = total", () => {
    const cols = storePnl(js, range, ["s1", "s2"], chart);
    expect(cols.map((c) => c.key)).toEqual(["s1", "s2", "none", "total"]);
    const by = Object.fromEntries(cols.map((c) => [c.key, c.pnl]));
    expect(by.s1!.expenses).toBe(50);
    expect(by.none!.revenue).toBe(100);
    for (const k of ["revenue", "cogs", "expenses", "result"] as const) expect(by.s1![k] + by.s2![k] + by.none![k]).toBe(by.total![k]);
  });
  it("tags income and expense lines only", () => {
    const d = { lines: [L("1100", 5, 0), L("4000", 0, 5)] };
    const t = tagStore(d, "s1", chart);
    expect(t.lines.map((l) => l.locationId)).toEqual([undefined, "s1"]);
    expect(d.lines[1]).not.toHaveProperty("locationId");
  });
});
