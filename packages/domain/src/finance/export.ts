import { fiscalYearPeriods } from "./calendar";
import type { Journal } from "./journal";
import { fromMinor } from "./money";

export type CsvTable = { head: string[]; rows: (string | number)[][] };

/** First and last day of the fiscal year that starts in `fy`. */
export function fiscalYearRange(startMonth: number, fy: number): { from: string; to: string } {
  const p = fiscalYearPeriods(startMonth, fy);
  return { from: p[0].start, to: p[11].end };
}

/** The date 8 years after the end of the fiscal year (the retention period for the books). */
export function keptUntil(fiscalYearEnd: string): string {
  const [y, m, d] = fiscalYearEnd.split("-").map(Number);
  const last = new Date(Date.UTC(y + 8, m, 0)).getUTCDate();
  return `${y + 8}-${String(m).padStart(2, "0")}-${String(Math.min(d, last)).padStart(2, "0")}`;
}

const inYear = (journals: readonly Journal[], companyId: string, range: { from: string; to: string }) =>
  journals.filter((j) => j.companyId === companyId && j.date >= range.from && j.date <= range.to).sort((a, b) => a.date.localeCompare(b.date) || a.number.localeCompare(b.number));

/** One row per journal line of one book and fiscal year, amounts in major units; the fx rate is book units per foreign unit. */
export function journalLinesTable(journals: readonly Journal[], companyId: string, range: { from: string; to: string }, bookCurrency: string): CsvTable {
  const rows = inYear(journals, companyId, range).flatMap((j) =>
    j.lines.map((l) => {
      const book = l.debit + l.credit;
      return [
        j.number,
        j.date,
        l.account,
        fromMinor(l.debit, bookCurrency),
        fromMinor(l.credit, bookCurrency),
        l.fx?.currency ?? "",
        l.fx && l.fx.amount !== 0 ? Math.round((fromMinor(book, bookCurrency) / fromMinor(l.fx.amount, l.fx.currency)) * 1e6) / 1e6 : "",
        j.source === "manual" ? "manual" : j.source.key,
        j.reversalOf ?? "",
        j.placeholder ? "placeholder" : "",
      ];
    }),
  );
  return { head: ["Journal number", "Date", "Account", "Debit", "Credit", "FX currency", "FX rate", "Source key", "Reversal of", "Placeholder"], rows };
}

export type SummaryLine = { month: string; account: string; debit: number; credit: number; entries: number };

/** Port of ENZI-ERP-V1 summariseLines: the lines summed by month and account, with the number of journals behind each, in month then account order. */
export function summariseLines(journals: readonly Journal[]): SummaryLine[] {
  const groups = new Map<string, SummaryLine & { numbers: Set<string> }>();
  for (const j of journals) {
    const month = j.date.slice(0, 7);
    for (const l of j.lines) {
      if (!Number.isSafeInteger(l.debit) || !Number.isSafeInteger(l.credit)) throw new Error(`summariseLines: ${j.number} has an amount that is not whole minor units`);
      const key = `${month}|${l.account}`;
      const g = groups.get(key) ?? { month, account: l.account, debit: 0, credit: 0, entries: 0, numbers: new Set<string>() };
      g.debit += l.debit;
      g.credit += l.credit;
      g.numbers.add(j.number);
      groups.set(key, g);
    }
  }
  return [...groups.values()]
    .map(({ numbers, ...g }) => ({ ...g, entries: numbers.size }))
    .sort((a, b) => a.month.localeCompare(b.month) || a.account.localeCompare(b.account));
}

/** Monthly totals per account for one book and fiscal year, amounts in major units. */
export function monthlySummaryTable(journals: readonly Journal[], companyId: string, range: { from: string; to: string }, bookCurrency: string): CsvTable {
  const rows = summariseLines(inYear(journals, companyId, range)).map((s) => [s.month, s.account, fromMinor(s.debit, bookCurrency), fromMinor(s.credit, bookCurrency), s.entries]);
  return { head: ["Month", "Account", "Debit", "Credit", "Journals"], rows };
}
