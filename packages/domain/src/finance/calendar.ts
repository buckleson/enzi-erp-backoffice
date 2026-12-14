import { z } from "zod";

import { isRealDate } from "../dates";

export const PeriodSchema = z.object({
  /** `<companyId>-<FY>-<nn>`, FY = the calendar year the fiscal year starts in. */
  id: z.string().min(1),
  companyId: z.string().min(1),
  fiscalYear: z.number().int(),
  no: z.number().int().min(1).max(12),
  start: z.string(),
  end: z.string(),
  status: z.enum(["open", "closed"]),
  closedBy: z.string().optional(),
  closedAt: z.string().optional(),
  reopens: z.array(z.object({ by: z.string(), at: z.string(), reason: z.string() })),
});
export type Period = z.infer<typeof PeriodSchema>;

export type PeriodPlan = { fiscalYear: number; no: number; start: string; end: string };

const pad = (n: number, w = 2) => String(n).padStart(w, "0");
const lastDay = (year: number, month: number) => new Date(Date.UTC(year, month, 0)).getUTCDate();

/** The 12 monthly periods of the fiscal year that starts in `fy` (a calendar year) at `startMonth` (1-12). */
export function fiscalYearPeriods(startMonth: number, fy: number): PeriodPlan[] {
  if (!Number.isInteger(fy) || fy < 1900 || fy > 9998) throw new RangeError("Give a fiscal year from 1900 to 9998.");
  if (!Number.isInteger(startMonth) || startMonth < 1 || startMonth > 12) throw new RangeError("The fiscal year starts in month 1 to 12.");
  return Array.from({ length: 12 }, (_, i) => {
    const m0 = startMonth - 1 + i;
    const year = fy + Math.floor(m0 / 12);
    const month = (m0 % 12) + 1;
    return {
      fiscalYear: fy,
      no: i + 1,
      start: `${pad(year, 4)}-${pad(month)}-01`,
      end: `${pad(year, 4)}-${pad(month)}-${pad(lastDay(year, month))}`,
    };
  });
}

/** The same periods as open records of one book, with ids `<companyId>-<FY>-<nn>`. */
export function bookPeriods(companyId: string, startMonth: number, fy: number): Period[] {
  return fiscalYearPeriods(startMonth, fy).map((p) => ({
    ...p,
    id: `${companyId}-${p.fiscalYear}-${pad(p.no)}`,
    companyId,
    status: "open" as const,
    reopens: [],
  }));
}

/** The period that holds `date` (YYYY-MM-DD), or undefined when none does. */
export function periodOf<P extends { start: string; end: string }>(periods: readonly P[], date: string): P | undefined {
  if (!isRealDate(date)) return undefined;
  return periods.find((p) => p.start <= date && date <= p.end);
}
