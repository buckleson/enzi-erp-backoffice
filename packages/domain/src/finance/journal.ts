import { z } from "zod";

import { isRealDate } from "../dates";
import type { Result } from "../procurement/requisition";
import { bookProblem, STARTER_CHART, type AccountSubType, type AccountType, type Book, type ChartAccount } from "./books";

export const JournalLineSchema = z.object({
  account: z.string().min(1),
  /** The store (cost centre) this income or expense line belongs to. */
  locationId: z.string().min(1).optional(),
  /** Whole minor units of the book currency; one side only. */
  debit: z.number(),
  credit: z.number(),
  fx: z.object({ currency: z.string().min(1), amount: z.number() }).optional(),
  memo: z.string().optional(),
});
export type JournalLine = z.infer<typeof JournalLineSchema>;

export const JournalSchema = z.object({
  /** `JE-<IN|SG>-<FY>-<000001>`. */
  number: z.string().min(1),
  companyId: z.string().min(1),
  date: z.string(),
  periodId: z.string().min(1),
  source: z.union([z.object({ type: z.string().min(1), id: z.string().min(1), key: z.string().min(1) }), z.literal("manual")]),
  memo: z.string(),
  lines: z.array(JournalLineSchema),
  placeholder: z.boolean().optional(),
  reversalOf: z.string().optional(),
  by: z.string().min(1),
  at: z.string().min(1),
});
export type Journal = z.infer<typeof JournalSchema>;

const isMinor = (n: unknown): n is number => typeof n === "number" && Number.isSafeInteger(n);

/** One sentence when the journal cannot be posted to this book, else undefined. Account problems of every line come first, joined by a space. */
export function validateJournal(
  j: Pick<Journal, "lines"> & { reversalOf?: string },
  book: Book,
  chart: readonly ChartAccount[] = STARTER_CHART,
  storeIds?: readonly string[],
): string | undefined {
  const problem = bookProblem(book);
  if (problem) return problem;
  if (j.lines.length < 2) return "A journal needs at least two lines.";
  const headings = new Set(chart.flatMap((c) => (c.parentCode ? [c.parentCode] : [])));
  const bad: string[] = [];
  for (const [i, l] of j.lines.entries()) {
    const n = i + 1;
    const acc = chart.find((c) => c.code === l.account);
    if (!acc) bad.push(`Line ${n}: account ${l.account} is not in the chart.`);
    else if (acc.status === "retired" && !j.reversalOf) bad.push(`Line ${n}: ${acc.code} ${acc.name} is retired.`);
    else if (headings.has(acc.code)) bad.push(`Line ${n}: ${acc.code} ${acc.name} is a heading; post to one of its accounts.`);
    else if (storeIds && l.locationId !== undefined && !storeIds.includes(l.locationId)) bad.push(`Line ${n}: store ${l.locationId} is not a store.`);
  }
  if (bad.length) return bad.join(" ");
  let debits = 0;
  let credits = 0;
  for (const [i, l] of j.lines.entries()) {
    const n = i + 1;
    if (!isMinor(l.debit) || !isMinor(l.credit)) return `Line ${n}: amounts must be whole minor units.`;
    if (l.debit < 0 || l.credit < 0) return `Line ${n}: amounts must be above zero.`;
    if (l.debit > 0 && l.credit > 0) return `Line ${n}: a line is a debit or a credit, not both.`;
    if (l.debit === 0 && l.credit === 0) return `Line ${n}: a line needs a debit or a credit.`;
    debits += l.debit;
    credits += l.credit;
    if (!Number.isSafeInteger(debits) || !Number.isSafeInteger(credits)) return "The totals are too large.";
  }
  if (debits !== credits) return `Debits ${debits} and credits ${credits} are not equal.`;
  return undefined;
}

/** `JE-IN-2627-000001`: company code (SG/IN), fiscal year as two+two digits, per company and year, highest + 1. */
export function nextJournalNumber(companyCode: string, fy: string, existing: readonly string[]): string {
  if (!/^[A-Z]{2}$/.test(companyCode)) throw new RangeError("The company code is two capital letters.");
  if (!/^\d{4}$/.test(fy)) throw new RangeError("Give the fiscal year as four digits, like 2627.");
  const prefix = `JE-${companyCode}-${fy}-`;
  let max = 0;
  for (const n of existing) {
    const m = n.startsWith(prefix) ? /^\d{6,}$/.exec(n.slice(prefix.length)) : null;
    if (m) max = Math.max(max, Number(m[0]));
  }
  return `${prefix}${String(max + 1).padStart(6, "0")}`;
}

/** Whether another journal in `all` reverses this one. */
export function isReversed(j: Pick<Journal, "number" | "companyId">, all: readonly Journal[]): boolean {
  return all.some((x) => x.companyId === j.companyId && x.reversalOf === j.number);
}

export type NewJournal = Omit<Journal, "number" | "periodId">;

/** The mirror entry of `j` (sides swapped), dated `date`, made at `at` (a timestamp; defaults to `date`); the caller numbers it and finds its period. */
export function reverseJournal(j: Journal, date: string, by: string, reason: string, all: readonly Journal[], at: string = date): Result<{ journal: NewJournal }> {
  if (j.reversalOf) return { ok: false, error: `${j.number} is itself a reversal; it cannot be reversed.` };
  if (isReversed(j, all)) return { ok: false, error: `${j.number} is already reversed.` };
  if (!reason.trim()) return { ok: false, error: "Say why the journal is being reversed." };
  if (!isRealDate(date)) return { ok: false, error: "Give the reversal date as YYYY-MM-DD." };
  const journal: NewJournal = {
    companyId: j.companyId,
    date,
    source: "manual",
    memo: `Reversal of ${j.number}: ${reason.trim()}`,
    lines: j.lines.map((l) => ({ ...l, debit: l.credit, credit: l.debit })),
    reversalOf: j.number,
    by,
    at,
    ...(j.placeholder ? { placeholder: true } : {}),
  };
  return { ok: true, patch: { journal } };
}

export type TrialRow = {
  code: string;
  name: string;
  /** Absent for a code the chart does not have. */
  type?: AccountType;
  subType?: AccountSubType;
  parentCode?: string;
  opening: number;
  debit: number;
  credit: number;
  closing: number;
};

/**
 * Per account: balance before `from`, movement from..to, balance at `to`; each on the account's normal side. Empty range gives [].
 * `range.locationId`: a string keeps that location only, null keeps untagged lines only, absent keeps all.
 */
export function trialBalance(
  journals: readonly Journal[],
  range: { companyId: string; from: string; to: string; locationId?: string | null },
  chart: readonly ChartAccount[] = STARTER_CHART,
): TrialRow[] {
  const { companyId, from, to, locationId } = range;
  if (from > to) return [];
  const sums = new Map<string, { before: number; debit: number; credit: number }>();
  for (const j of journals) {
    if (j.companyId !== companyId || j.date > to) continue;
    for (const l of j.lines) {
      if (locationId !== undefined && (l.locationId ?? null) !== locationId) continue;
      const s = sums.get(l.account) ?? { before: 0, debit: 0, credit: 0 };
      if (j.date < from) s.before += l.debit - l.credit;
      else {
        s.debit += l.debit;
        s.credit += l.credit;
      }
      sums.set(l.account, s);
    }
  }
  return [...sums.keys()]
    .sort((x, y) => (x < y ? -1 : x > y ? 1 : 0))
    .map((code) => {
      const s = sums.get(code)!;
      const c = chart.find((x) => x.code === code);
      const sign = !c || c.normal === "debit" ? 1 : -1;
      const opening = sign * s.before + 0;
      return {
        code,
        name: c ? c.name : "Unknown account",
        ...(c ? { type: c.type, subType: c.subType, ...(c.parentCode ? { parentCode: c.parentCode } : {}) } : {}),
        opening,
        debit: s.debit,
        credit: s.credit,
        closing: opening + sign * (s.debit - s.credit) + 0,
      };
    });
}

/** The key that makes a posting once-only: `<type>:<id>` plus an optional step. */
export function sourceKey(type: string, id: string, step?: string): string {
  return step ? `${type}:${id}:${step}` : `${type}:${id}`;
}

/** The journal posted for this key, if any. */
export function findBySource(all: readonly Journal[], key: string): Journal | undefined {
  return all.find((j) => j.source !== "manual" && j.source.key === key);
}
