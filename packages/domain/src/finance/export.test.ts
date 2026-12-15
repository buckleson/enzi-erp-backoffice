import { fiscalYearRange, journalLinesTable, keptUntil, monthlySummaryTable, summariseLines } from "./export";
import type { Journal } from "./journal";

const j = (number: string, date: string, lines: Journal["lines"], extra: Partial<Journal> = {}): Journal => ({
  number, companyId: "co-in", date, periodId: "p", source: { type: "x", id: "1", key: "x:1" }, memo: "", lines, by: "u", at: "t", ...extra,
});
const L = (account: string, debit: number, credit: number) => ({ account, debit, credit });

describe("dates", () => {
  it("fiscal year range and 8-year retention", () => {
    expect(fiscalYearRange(4, 2026)).toEqual({ from: "2026-04-01", to: "2027-03-31" });
    expect(keptUntil("2027-03-31")).toBe("2035-03-31");
    expect(keptUntil("2023-12-31")).toBe("2031-12-31");
  });
});

describe("export", () => {
  const all = [
    j("B", "2026-05-10", [L("1100", 250, 0), L("4000", 0, 250)]),
    j("A", "2026-05-02", [L("1100", 100, 0), L("4000", 0, 100)], { reversalOf: "Z", placeholder: true, source: "manual" }),
    j("C", "2027-04-01", [L("1100", 1, 0), L("4000", 0, 1)]),
    j("D", "2026-05-03", [L("1100", 1, 0), L("4000", 0, 1)], { companyId: "co-sg" }),
  ];
  const range = fiscalYearRange(4, 2026);
  it("lines of one book and year, sorted, in major units", () => {
    const t = journalLinesTable(all, "co-in", range, "INR");
    expect(t.rows).toHaveLength(4);
    expect(t.rows[0]).toEqual(["A", "2026-05-02", "1100", 1, 0, "", "", "manual", "Z", "placeholder"]);
    expect(t.rows[2].slice(0, 5)).toEqual(["B", "2026-05-10", "1100", 2.5, 0]);
    expect(t.head).toHaveLength(t.rows[0].length);
  });
  it("fx rate is book units per foreign unit", () => {
    const t = journalLinesTable([j("F", "2026-05-02", [{ ...L("1100", 8300, 0), fx: { currency: "USD", amount: 100 } }])], "co-in", range, "INR");
    expect(t.rows[0].slice(5, 7)).toEqual(["USD", 83]);
  });
  it("monthly summary adds per account and counts journals", () => {
    expect(summariseLines(all.slice(0, 2))).toEqual([{ month: "2026-05", account: "1100", debit: 350, credit: 0, entries: 2 }, { month: "2026-05", account: "4000", debit: 0, credit: 350, entries: 2 }]);
    expect(monthlySummaryTable(all, "co-in", range, "INR").rows[0]).toEqual(["2026-05", "1100", 3.5, 0, 2]);
  });
  it("refuses fractional amounts", () => {
    expect(() => summariseLines([j("X", "2026-05-02", [L("1100", 1.5, 0)])])).toThrow(/whole minor units/);
  });
});
