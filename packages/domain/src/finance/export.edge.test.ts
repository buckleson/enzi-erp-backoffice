// S6.22 edges: per book x fiscal year export (31 Mar / 1 Apr boundaries, the other book left out, reversals with their originals),
// exact major units for large amounts, fx rate to 6 dp, summary totals equal to the line totals, fractional amounts refused, retention date.
import { fiscalYearRange, journalLinesTable, keptUntil, monthlySummaryTable, summariseLines } from "./export";
import type { Journal, JournalLine } from "./journal";

const j = (number: string, date: string, lines: JournalLine[], extra: Partial<Journal> = {}): Journal => ({
  number, companyId: "co-in", date, periodId: "p", source: { type: "sale", id: number, key: `sale:${number}` }, memo: "", lines, by: "u", at: "t", ...extra,
});
const L = (account: string, debit: number, credit: number, fx?: JournalLine["fx"]): JournalLine => ({ account, debit, credit, ...(fx ? { fx } : {}) });
const pair = (dr: string, cr: string, amount: number) => [L(dr, amount, 0), L(cr, 0, amount)];
const FY = fiscalYearRange(4, 2026);
const HEAD = ["Journal number", "Date", "Account", "Debit", "Credit", "FX currency", "FX rate", "Source key", "Reversal of", "Placeholder"];

describe("fiscalYearRange and keptUntil (AC 3, AC 4)", () => {
  it("FY 2026-27 is 1 Apr 2026 to 31 Mar 2027 and is kept until 31 Mar 2035", () => {
    expect(FY).toEqual({ from: "2026-04-01", to: "2027-03-31" });
    expect(keptUntil(FY.to)).toBe("2035-03-31");
  });
  it("a calendar-year book runs 1 Jan to 31 Dec", () => {
    expect(fiscalYearRange(1, 2026)).toEqual({ from: "2026-01-01", to: "2026-12-31" });
  });
  it("29 Feb stays 29 Feb in a leap year 8 years on, and becomes 28 Feb when that year is not a leap year (2100)", () => {
    expect(keptUntil("2028-02-29")).toBe("2036-02-29");
    expect(keptUntil("2092-02-29")).toBe("2100-02-28");
  });
});

describe("journalLinesTable (AC 3)", () => {
  const all = [
    j("JE-IN-2526-000099", "2026-03-31", pair("1100", "4000", 1)), // last day of the previous year
    j("JE-IN-2627-000001", "2026-04-01", pair("1100", "4000", 2)), // first day
    j("JE-IN-2627-000002", "2027-03-31", pair("1100", "4000", 3)), // last day
    j("JE-IN-2728-000001", "2027-04-01", pair("1100", "4000", 4)), // first day of the next year
    j("JE-SG-2627-000001", "2026-06-01", pair("1100", "4000", 5), { companyId: "co-sg" }), // other book
  ];

  it("keeps the year's first and last day and drops 31 Mar before and 1 Apr after, and the other book", () => {
    const t = journalLinesTable(all, "co-in", FY, "INR");
    expect(t.rows.map((r) => [r[0], r[1]])).toEqual([
      ["JE-IN-2627-000001", "2026-04-01"],
      ["JE-IN-2627-000001", "2026-04-01"],
      ["JE-IN-2627-000002", "2027-03-31"],
      ["JE-IN-2627-000002", "2027-03-31"],
    ]);
  });

  it("an empty book gives the header and no rows", () => {
    expect(journalLinesTable([], "co-in", FY, "INR")).toEqual({ head: HEAD, rows: [] });
    expect(journalLinesTable(all, "co-xx", FY, "INR").rows).toEqual([]);
  });

  it("every row has the ten columns in the header order", () => {
    const t = journalLinesTable(all, "co-in", FY, "INR");
    expect(t.head).toEqual(HEAD);
    for (const r of t.rows) expect(r).toHaveLength(HEAD.length);
  });

  it("exports a reversal and its original, with reversalOf filled only on the reversal", () => {
    const orig = j("JE-IN-2627-000010", "2026-05-01", pair("1100", "4000", 1000));
    const rev = j("JE-IN-2627-000011", "2026-05-02", pair("4000", "1100", 1000), { reversalOf: orig.number, source: "manual" });
    const t = journalLinesTable([rev, orig], "co-in", FY, "INR");
    expect(t.rows.map((r) => [r[0], r[2], r[3], r[4], r[7], r[8]])).toEqual([
      ["JE-IN-2627-000010", "1100", 10, 0, "sale:JE-IN-2627-000010", ""],
      ["JE-IN-2627-000010", "4000", 0, 10, "sale:JE-IN-2627-000010", ""],
      ["JE-IN-2627-000011", "4000", 10, 0, "manual", "JE-IN-2627-000010"],
      ["JE-IN-2627-000011", "1100", 0, 10, "manual", "JE-IN-2627-000010"],
    ]);
  });

  it("orders by date then journal number", () => {
    const t = journalLinesTable([j("B", "2026-05-01", [L("1", 1, 0)]), j("A", "2026-05-01", [L("1", 1, 0)]), j("C", "2026-04-30", [L("1", 1, 0)])], "co-in", FY, "INR");
    expect(t.rows.map((r) => r[0])).toEqual(["C", "A", "B"]);
  });

  it("major units are exact for ₹9,999,999,999,999.99 and for single paise; zero is never -0", () => {
    const t = journalLinesTable([j("X", "2026-05-01", [L("1100", 999_999_999_999_999, 0), L("4000", 0, 1), L("4100", 0, 7)])], "co-in", FY, "INR");
    expect(String(t.rows[0][3])).toBe("9999999999999.99");
    expect(t.rows[1][4]).toBe(0.01);
    expect(t.rows[2][4]).toBe(0.07);
    for (const r of t.rows) for (const v of [r[3], r[4]]) expect(Object.is(v, -0)).toBe(false);
  });

  it("uses the book currency (SGD)", () => {
    const sg = j("S", "2026-05-01", [L("1100", 12345, 0)], { companyId: "co-sg" });
    expect(journalLinesTable([sg], "co-sg", FY, "SGD").rows[0][3]).toBe(123.45);
  });

  it("fx rate is rounded to 6 decimals; no fx gives blanks; a zero foreign amount gives a blank rate", () => {
    const t = journalLinesTable(
      [
        j("F1", "2026-05-01", [L("1100", 100, 0, { currency: "USD", amount: 3 }), L("2000", 0, 100, { currency: "USD", amount: 0 }), L("4000", 0, 0)]),
        j("F2", "2026-05-02", [L("1100", 830_012_346, 0, { currency: "USD", amount: 10_000_000 })]),
      ],
      "co-in",
      FY,
      "INR",
    );
    expect(t.rows[0].slice(5, 7)).toEqual(["USD", 33.333333]); // 1.00 / 0.03
    expect(t.rows[1].slice(5, 7)).toEqual(["USD", ""]);
    expect(t.rows[2].slice(5, 7)).toEqual(["", ""]);
    expect(t.rows[3].slice(5, 7)).toEqual(["USD", 83.001235]); // 8,300,123.46 / 100,000.00
  });

  it("marks placeholder journals and leaves others blank", () => {
    const t = journalLinesTable([j("P", "2026-05-01", [L("1100", 1, 0)], { placeholder: true }), j("Q", "2026-05-02", [L("1100", 1, 0)], { placeholder: false })], "co-in", FY, "INR");
    expect(t.rows.map((r) => r[9])).toEqual(["placeholder", ""]);
  });
});

describe("summariseLines and monthlySummaryTable (AC 3)", () => {
  const all = [
    j("A", "2026-04-01", pair("1100", "4000", 101)),
    j("B", "2026-04-30", [L("1100", 202, 0), L("1100", 0, 2), L("4000", 0, 200)]), // same account twice in one journal
    j("C", "2026-06-15", pair("1100", "4000", 303)), // May has no lines
    j("D", "2027-03-31", pair("2400", "1100", 404)),
    j("E", "2027-04-01", pair("1100", "4000", 9999)), // next year
    j("F", "2026-04-10", pair("1100", "4000", 8888), { companyId: "co-sg" }),
  ];

  it("a journal is counted once per month and account even with two lines on that account", () => {
    expect(summariseLines([all[1]])).toEqual([
      { month: "2026-04", account: "1100", debit: 202, credit: 2, entries: 1 },
      { month: "2026-04", account: "4000", debit: 0, credit: 200, entries: 1 },
    ]);
  });

  it("months with no lines are left out, and the summary of one book and year equals its line totals per month and account", () => {
    const lines = journalLinesTable(all, "co-in", FY, "INR").rows;
    const summary = monthlySummaryTable(all, "co-in", FY, "INR");
    expect(summary.head).toEqual(["Month", "Account", "Debit", "Credit", "Journals"]);
    expect(summary.rows.map((r) => r[0])).not.toContain("2026-05");
    expect(summary.rows).toEqual([
      ["2026-04", "1100", 3.03, 0.02, 2],
      ["2026-04", "4000", 0, 3.01, 2],
      ["2026-06", "1100", 3.03, 0, 1],
      ["2026-06", "4000", 0, 3.03, 1],
      ["2027-03", "1100", 0, 4.04, 1],
      ["2027-03", "2400", 4.04, 0, 1],
    ]);
    const paise = (v: string | number) => Math.round(Number(v) * 100);
    for (const [month, account, dr, crd] of summary.rows) {
      const mine = lines.filter((l) => String(l[1]).startsWith(String(month)) && l[2] === account);
      expect(mine.reduce((n, l) => n + paise(l[3]), 0)).toBe(paise(dr));
      expect(mine.reduce((n, l) => n + paise(l[4]), 0)).toBe(paise(crd));
    }
  });

  it("an empty book gives the header only", () => {
    expect(monthlySummaryTable([], "co-in", FY, "INR")).toEqual({ head: ["Month", "Account", "Debit", "Credit", "Journals"], rows: [] });
    expect(summariseLines([])).toEqual([]);
  });

  it("sums whole minor units exactly (0.10 x 10 is 1.00)", () => {
    const tenths = Array.from({ length: 10 }, (_, i) => j(`T${i}`, "2026-05-01", pair("1100", "4000", 10)));
    expect(monthlySummaryTable(tenths, "co-in", FY, "INR").rows[0]).toEqual(["2026-05", "1100", 1, 0, 10]);
  });

  it.each([
    ["a fraction in a debit", L("1100", 0.5, 0)],
    ["a fraction in a credit", L("1100", 0, 10.01)],
    ["NaN", L("1100", Number.NaN, 0)],
    ["an unsafe integer", L("1100", 2 ** 53, 0)],
  ])("refuses %s", (_name, line) => {
    expect(() => summariseLines([j("X", "2026-05-01", [line])])).toThrow(/X has an amount that is not whole minor units/);
    expect(() => monthlySummaryTable([j("X", "2026-05-01", [line])], "co-in", FY, "INR")).toThrow(/whole minor units/);
  });

  it("a fractional amount in another book or year does not stop the export", () => {
    const stray = [j("Y", "2027-04-01", [L("1100", 0.5, 0)]), j("Z", "2026-05-01", [L("1100", 0.5, 0)], { companyId: "co-sg" })];
    expect(monthlySummaryTable([...stray, all[0]], "co-in", FY, "INR").rows).toHaveLength(2);
  });

  it("a month total past the safe range throws rather than drift", () => {
    const big = [j("G1", "2026-05-01", [L("1100", 2 ** 52, 0)]), j("G2", "2026-05-02", [L("1100", 2 ** 52, 0)])];
    expect(() => monthlySummaryTable(big, "co-in", FY, "INR")).toThrow(/not a safe whole number/);
  });
});
