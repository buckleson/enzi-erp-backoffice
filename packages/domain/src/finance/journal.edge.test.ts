import { describe, expect, it } from "vitest";

import type { Book } from "./books";
import {
  findBySource,
  isReversed,
  JournalSchema,
  nextJournalNumber,
  reverseJournal,
  sourceKey,
  trialBalance,
  validateJournal,
  type Journal,
  type JournalLine,
  type TrialRow,
} from "./journal";

const book: Book = { companyId: "co-in", currency: "INR", fiscalStartMonth: 4, status: "active", settings: [] };
const L = (account: string, debit: number, credit: number, extra: Partial<JournalLine> = {}): JournalLine => ({ account, debit, credit, ...extra });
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

function deepFreeze<T>(o: T): T {
  if (o && typeof o === "object") {
    for (const v of Object.values(o)) deepFreeze(v);
    Object.freeze(o);
  }
  return o;
}

const MAX = Number.MAX_SAFE_INTEGER;
const sum = (rows: TrialRow[], k: "debit" | "credit") => rows.reduce((s, r) => s + r[k], 0);
const row = (rows: TrialRow[], code: string) => rows.find((r) => r.code === code);

describe("JournalSchema (AC1)", () => {
  it("parses a manual journal and a sourced one with optional fields", () => {
    expect(JournalSchema.safeParse(j()).success).toBe(true);
    const full = j({
      source: { type: "grn", id: "7", key: "grn:7" },
      placeholder: true,
      reversalOf: "JE-IN-2627-000009",
      lines: [L("1100", 500, 0, { fx: { currency: "USD", amount: 6 }, memo: "x" }), L("4000", 0, 500)],
    });
    expect(JournalSchema.parse(full)).toEqual(full);
  });
  it("refuses a source that is neither 'manual' nor a complete {type,id,key}", () => {
    expect(JournalSchema.safeParse({ ...j(), source: "auto" }).success).toBe(false);
    expect(JournalSchema.safeParse({ ...j(), source: { type: "grn", id: "7" } }).success).toBe(false);
    expect(JournalSchema.safeParse({ ...j(), source: { type: "", id: "7", key: "k" } }).success).toBe(false);
  });
  it("refuses missing required fields and blank ids", () => {
    const { by: _by, ...noBy } = j();
    expect(JournalSchema.safeParse(noBy).success).toBe(false);
    expect(JournalSchema.safeParse({ ...j(), number: "" }).success).toBe(false);
    expect(JournalSchema.safeParse({ ...j(), companyId: "" }).success).toBe(false);
    expect(JournalSchema.safeParse({ ...j(), lines: [{ account: "", debit: 1, credit: 0 }] }).success).toBe(false);
  });
});

describe("validateJournal edges (AC1)", () => {
  it("refuses 0 and 1 lines; accepts exactly 2", () => {
    expect(validateJournal({ lines: [] }, book)).toMatch(/two lines/);
    expect(validateJournal({ lines: [L("1100", 5, 0)] }, book)).toMatch(/two lines/);
    expect(validateJournal({ lines: [L("1100", 5, 0), L("4000", 0, 5)] }, book)).toBeUndefined();
  });
  it("draft book is refused first, even for a valid journal", () => {
    expect(validateJournal(j(), { ...book, status: "draft" })).toMatch(/not set up/);
    expect(validateJournal({ lines: [] }, { ...book, status: "draft" })).toMatch(/not set up/);
  });
  it.each([
    ["NaN", Number.NaN],
    ["Infinity", Number.POSITIVE_INFINITY],
    ["0.5", 0.5],
    ["MAX_SAFE+1", MAX + 1],
    ["1e-9", 1e-9],
  ])("refuses a non-integer/unsafe amount: %s", (_n, v) => {
    expect(validateJournal({ lines: [L("1100", v, 0), L("4000", 0, v)] }, book)).toMatch(/whole minor units/);
    expect(validateJournal({ lines: [L("1100", 0, v), L("4000", v, 0)] }, book)).toMatch(/whole minor units/);
  });
  it("accepts MAX_SAFE as a single amount (boundary)", () => {
    expect(validateJournal({ lines: [L("1100", MAX, 0), L("4000", 0, MAX)] }, book)).toBeUndefined();
  });
  it("refuses totals that overflow the safe range", () => {
    expect(validateJournal({ lines: [L("1100", MAX, 0), L("1100", 1, 0), L("4000", 0, MAX), L("4000", 0, 1)] }, book)).toMatch(/too large/);
  });
  it("refuses negatives on either side, including -1 balancing -1", () => {
    expect(validateJournal({ lines: [L("1100", -1, 0), L("4000", -1, 0)] }, book)).toMatch(/above zero/);
    expect(validateJournal({ lines: [L("1100", 0, -1), L("4000", 0, -1)] }, book)).toMatch(/above zero/);
  });
  it("names the offending line number", () => {
    expect(validateJournal({ lines: [L("1100", 5, 0), L("4000", 0, 3), L("4000", 2, 2)] }, book)).toMatch(/^Line 3: .*not both/);
    expect(validateJournal({ lines: [L("1100", 5, 0), L("", 0, 5)] }, book)).toMatch(/^Line 2: .*not in the chart/);
  });
  it("refuses an account code that only looks like one (whitespace, padding)", () => {
    expect(validateJournal({ lines: [L(" 1100", 5, 0), L("4000", 0, 5)] }, book)).toMatch(/not in the chart/);
    expect(validateJournal({ lines: [L("01100", 5, 0), L("4000", 0, 5)] }, book)).toMatch(/not in the chart/);
  });
  it("refuses an off-by-one imbalance in either direction", () => {
    expect(validateJournal({ lines: [L("1100", 501, 0), L("4000", 0, 500)] }, book)).toMatch(/not equal/);
    expect(validateJournal({ lines: [L("1100", 500, 0), L("4000", 0, 501)] }, book)).toMatch(/not equal/);
  });
  it("accepts many lines that balance, and one account on both sides across lines", () => {
    const lines = [...Array.from({ length: 50 }, (_, i) => L("5000", i + 1, 0)), L("1100", 0, 1275)];
    expect(validateJournal({ lines }, book)).toBeUndefined();
    expect(validateJournal({ lines: [L("1100", 300, 0), L("1100", 0, 300)] }, book)).toBeUndefined();
  });
  it("does not mutate frozen input", () => {
    const frozen = deepFreeze(j());
    expect(() => validateJournal(frozen, book)).not.toThrow();
  });
});

describe("nextJournalNumber edges (AC2)", () => {
  it("is highest + 1, not count + 1 (gaps)", () => {
    expect(nextJournalNumber("IN", "2627", ["JE-IN-2627-000001", "JE-IN-2627-000005"])).toBe("JE-IN-2627-000006");
    expect(nextJournalNumber("IN", "2627", ["JE-IN-2627-000005", "JE-IN-2627-000001"])).toBe("JE-IN-2627-000006");
  });
  it("keeps companies and fiscal years apart", () => {
    const ex = ["JE-SG-2627-000040", "JE-IN-2526-000099", "JE-IN-2728-000003"];
    expect(nextJournalNumber("IN", "2627", ex)).toBe("JE-IN-2627-000001");
    expect(nextJournalNumber("SG", "2627", ex)).toBe("JE-SG-2627-000041");
  });
  it("ignores malformed existing numbers", () => {
    const ex = ["JE-IN-2627-00009", "JE-IN-2627-abcdef", "JE-IN-2627-000009x", "je-in-2627-000050", "XJE-IN-2627-000070", "JE-IN-2627-", ""];
    expect(nextJournalNumber("IN", "2627", ex)).toBe("JE-IN-2627-000001");
  });
  it("rolls past 999999 to seven digits and reads seven-digit numbers back", () => {
    expect(nextJournalNumber("IN", "2627", ["JE-IN-2627-999999"])).toBe("JE-IN-2627-1000000");
    expect(nextJournalNumber("IN", "2627", ["JE-IN-2627-1000000", "JE-IN-2627-000003"])).toBe("JE-IN-2627-1000001");
  });
  it("rejects a bad company code or fiscal year", () => {
    for (const c of ["", "in", "IND", "I1"]) expect(() => nextJournalNumber(c, "2627", [])).toThrow(RangeError);
    for (const fy of ["", "26", "26-27", "26270", "abcd"]) expect(() => nextJournalNumber("IN", fy, [])).toThrow(RangeError);
  });
  it("does not mutate a frozen list", () => {
    const ex = Object.freeze(["JE-IN-2627-000002"]);
    expect(nextJournalNumber("IN", "2627", ex)).toBe("JE-IN-2627-000003");
    expect(ex).toEqual(["JE-IN-2627-000002"]);
  });
});

describe("reverseJournal edges (AC3)", () => {
  it("returns no number or periodId, source manual, by/date set, memo with trimmed reason", () => {
    const orig = deepFreeze(j({ source: { type: "grn", id: "7", key: "grn:7" } }));
    const r = reverseJournal(orig, "2026-06-01", "fin", "  wrong vendor  ", [orig]);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    const nj = r.patch.journal;
    expect(nj).not.toHaveProperty("number");
    expect(nj).not.toHaveProperty("periodId");
    expect(nj).toMatchObject({ source: "manual", date: "2026-06-01", by: "fin", companyId: "co-in", reversalOf: orig.number });
    expect(nj.memo).toBe("Reversal of JE-IN-2627-000001: wrong vendor");
    // input untouched
    expect(orig.lines).toEqual([L("1100", 500, 0), L("4000", 0, 500)]);
  });
  it("keeps fx and line memo, swaps sides on every line of a many-line journal", () => {
    const lines = [
      L("1300", 700, 0, { fx: { currency: "USD", amount: 9 }, memo: "goods" }),
      L("1400", 126, 0),
      L("2000", 0, 826, { fx: { currency: "USD", amount: 10 } }),
    ];
    const orig = deepFreeze(j({ lines }));
    const r = reverseJournal(orig, "2026-06-01", "u", "r", []);
    if (!r.ok) throw new Error(r.error);
    expect(r.patch.journal.lines).toEqual([
      L("1300", 0, 700, { fx: { currency: "USD", amount: 9 }, memo: "goods" }),
      L("1400", 0, 126),
      L("2000", 826, 0, { fx: { currency: "USD", amount: 10 } }),
    ]);
    expect(validateJournal(r.patch.journal, book)).toBeUndefined();
  });
  it("carries placeholder over only when set", () => {
    const p = reverseJournal(j({ placeholder: true }), "2026-06-01", "u", "r", []);
    const n = reverseJournal(j({ placeholder: false }), "2026-06-01", "u", "r", []);
    expect(p.ok && p.patch.journal.placeholder).toBe(true);
    expect(n.ok && "placeholder" in n.patch.journal).toBe(false);
  });
  it("refuses reversing a reversal even when the original is absent from all", () => {
    const rev = j({ number: "JE-IN-2627-000002", reversalOf: "JE-IN-2627-000001" });
    expect(reverseJournal(rev, "2026-06-01", "u", "r", []).ok).toBe(false);
  });
  it("refuses a second reversal once the first is in all; a reversal in another company does not count", () => {
    const orig = j();
    const r1 = reverseJournal(orig, "2026-06-01", "u", "r", [orig]);
    if (!r1.ok) throw new Error(r1.error);
    const posted: Journal = { ...r1.patch.journal, number: "JE-IN-2627-000002", periodId: "co-in-2026-03" };
    const r2 = reverseJournal(orig, "2026-06-02", "u", "again", [orig, posted]);
    expect(r2).toEqual({ ok: false, error: "JE-IN-2627-000001 is already reversed." });
    const otherCo = { ...posted, companyId: "co-sg" };
    expect(isReversed(orig, [orig, otherCo])).toBe(false);
    expect(reverseJournal(orig, "2026-06-02", "u", "again", [orig, otherCo]).ok).toBe(true);
  });
  it.each(["", " ", "\t\n"])("refuses a blank reason %j", (reason) => {
    expect(reverseJournal(j(), "2026-06-01", "u", reason, []).ok).toBe(false);
  });
  it.each(["2026-02-30", "2026-6-1", "", "01-06-2026"])("refuses an invalid date %j", (d) => {
    expect(reverseJournal(j(), d, "u", "r", []).ok).toBe(false);
  });
});

describe("trialBalance edges (AC4)", () => {
  const co = "co-in";
  it("from and to are inclusive; the day before from is opening; after to is excluded", () => {
    const all = [
      j({ date: "2026-05-31", lines: [L("1100", 100, 0), L("3000", 0, 100)] }),
      j({ date: "2026-06-01", lines: [L("1100", 10, 0), L("4000", 0, 10)] }),
      j({ date: "2026-06-30", lines: [L("1100", 1, 0), L("4000", 0, 1)] }),
      j({ date: "2026-07-01", lines: [L("1100", 1000, 0), L("4000", 0, 1000)] }),
    ];
    const rows = trialBalance(all, { companyId: co, from: "2026-06-01", to: "2026-06-30" });
    expect(row(rows, "1100")).toMatchObject({ opening: 100, debit: 11, credit: 0, closing: 111 });
    expect(row(rows, "4000")).toMatchObject({ opening: 0, debit: 0, credit: 11, closing: 11 });
    expect(row(rows, "3000")).toMatchObject({ opening: 100, debit: 0, credit: 0, closing: 100 });
  });
  it("a single-day range (from === to) works", () => {
    const rows = trialBalance([j({ date: "2026-06-15" })], { companyId: co, from: "2026-06-15", to: "2026-06-15" });
    expect(row(rows, "1100")).toMatchObject({ opening: 0, debit: 500, closing: 500 });
  });
  it("empty journals or inverted range give []", () => {
    expect(trialBalance([], { companyId: co, from: "2026-01-01", to: "2026-12-31" })).toEqual([]);
    expect(trialBalance([j()], { companyId: co, from: "2026-05-11", to: "2026-05-10" })).toEqual([]);
  });
  it("excludes other companies' journals", () => {
    const all = [j(), j({ companyId: "co-sg", lines: [L("1100", 9999, 0), L("4000", 0, 9999)] })];
    const rows = trialBalance(all, { companyId: co, from: "2026-01-01", to: "2026-12-31" });
    expect(row(rows, "1100")).toMatchObject({ debit: 500, closing: 500 });
  });
  it("a reversal pair nets to zero closing (movement shown gross)", () => {
    const orig = j();
    const r = reverseJournal(orig, "2026-05-20", "u", "r", [orig]);
    if (!r.ok) throw new Error(r.error);
    const rev: Journal = { ...r.patch.journal, number: "JE-IN-2627-000002", periodId: "p" };
    const rows = trialBalance([orig, rev], { companyId: co, from: "2026-05-01", to: "2026-05-31" });
    expect(row(rows, "1100")).toMatchObject({ debit: 500, credit: 500, closing: 0 });
    expect(row(rows, "4000")).toMatchObject({ debit: 500, credit: 500, closing: 0 });
  });
  it("4050 Sales returns (contra income) shows a debit balance as positive", () => {
    const rows = trialBalance([j({ lines: [L("4050", 80, 0), L("1100", 0, 80)] })], { companyId: co, from: "2026-05-01", to: "2026-05-31" });
    expect(row(rows, "4050")).toMatchObject({ debit: 80, credit: 0, closing: 80 });
    expect(row(rows, "1100")).toMatchObject({ closing: -80 });
  });
  it("an asset with a credit balance closes negative (overdrawn bank); a liability with a debit balance too", () => {
    const rows = trialBalance(
      [j({ date: "2026-04-01", lines: [L("2000", 30, 0), L("1100", 0, 30)] })],
      { companyId: co, from: "2026-05-01", to: "2026-05-31" },
    );
    expect(row(rows, "1100")).toMatchObject({ opening: -30, debit: 0, credit: 0, closing: -30 });
    expect(row(rows, "2000")).toMatchObject({ opening: -30, closing: -30 });
  });
  it("one account on both sides across lines nets in closing", () => {
    const rows = trialBalance([j({ lines: [L("1100", 300, 0), L("1100", 0, 120), L("4000", 0, 180)] })], { companyId: co, from: "2026-05-01", to: "2026-05-31" });
    expect(row(rows, "1100")).toMatchObject({ debit: 300, credit: 120, closing: 180 });
  });
  it("rows follow chart order, one row per used account only", () => {
    const rows = trialBalance([j({ lines: [L("5000", 5, 0), L("1100", 0, 5)] })], { companyId: co, from: "2026-01-01", to: "2026-12-31" });
    expect(rows.map((r) => r.code)).toEqual(["1100", "5000"]);
    expect(row(rows, "5000")?.name).toBe("COGS");
  });
  it("total Dr = total Cr and debit-normal closings = credit-normal closings on many balanced journals", () => {
    const codes = ["1100", "1300", "1400", "2000", "2200", "3000", "4000", "4050", "5000", "6100"];
    const all: Journal[] = [];
    let seed = 7;
    const rnd = (n: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % n;
    };
    for (let i = 0; i < 60; i++) {
      const lines: JournalLine[] = [];
      let total = 0;
      for (let k = 0; k < 1 + rnd(4); k++) {
        const amt = 1 + rnd(100000);
        total += amt;
        lines.push(L(codes[rnd(codes.length)]!, amt, 0));
      }
      lines.push(L(codes[rnd(codes.length)]!, 0, total));
      const month = String(1 + rnd(12)).padStart(2, "0");
      all.push(j({ number: `n${i}`, date: `2026-${month}-15`, lines }));
    }
    const range = { companyId: co, from: "2026-04-01", to: "2026-09-30" };
    const rows = trialBalance(deepFreeze(all), range);
    expect(rows.length).toBeGreaterThan(0);
    expect(sum(rows, "debit")).toBe(sum(rows, "credit"));
    const debitSide = new Set(["1100", "1300", "1400", "4050", "5000", "6100"]);
    const net = rows.reduce((s, r) => s + (debitSide.has(r.code) ? r.closing : -r.closing), 0);
    expect(net).toBe(0);
    const openNet = rows.reduce((s, r) => s + (debitSide.has(r.code) ? r.opening : -r.opening), 0);
    expect(openNet).toBe(0);
  });
  it("shows a line on an account outside the chart as Unknown account, never dropped (E8.2 AC3)", () => {
    const rows = trialBalance([j({ lines: [L("9999", 5, 0), L("4000", 0, 5)] })], { companyId: co, from: "2026-01-01", to: "2026-12-31" });
    expect(rows.map((r) => r.code)).toEqual(["4000", "9999"]);
    const unknown = rows.find((r) => r.code === "9999")!;
    expect(unknown.name).toBe("Unknown account");
    expect(unknown).not.toHaveProperty("type");
    expect(unknown).not.toHaveProperty("subType");
    expect(unknown).not.toHaveProperty("parentCode");
  });
});

describe("sourceKey / findBySource edges (AC5)", () => {
  it("an empty step is treated as no step", () => {
    expect(sourceKey("grn", "7", "")).toBe("grn:7");
    expect(sourceKey("grn", "7", undefined)).toBe("grn:7");
  });
  it("distinguishes steps and does not prefix-match", () => {
    const a = j({ number: "a", source: { type: "grn", id: "7", key: sourceKey("grn", "7", "accrual") } });
    const b = j({ number: "b", source: { type: "grn", id: "7", key: sourceKey("grn", "7") } });
    const c = j({ number: "c", source: { type: "grn", id: "70", key: sourceKey("grn", "70") } });
    expect(findBySource([a, b, c], "grn:7")).toBe(b);
    expect(findBySource([a, b, c], "grn:7:accrual")).toBe(a);
    expect(findBySource([a, c], "grn:7")).toBeUndefined();
  });
  it("never matches manual journals and returns the first match", () => {
    const first = j({ number: "first", source: { type: "x", id: "1", key: "k" } });
    const second = j({ number: "second", source: { type: "x", id: "1", key: "k" } });
    expect(findBySource([j(), first, second], "k")).toBe(first);
    expect(findBySource([j()], "manual")).toBeUndefined();
    expect(findBySource([], "k")).toBeUndefined();
  });
});
