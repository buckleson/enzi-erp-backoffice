import { z } from "zod";

import { isRealDate } from "../dates";
import type { Actor, Result } from "../procurement/requisition";

export const SETTING_KEYS = ["transferMarkupPct", "importIgstRecoverable"] as const;
export type SettingKey = (typeof SETTING_KEYS)[number];

export const BookSettingSchema = z.object({
  key: z.enum(SETTING_KEYS),
  value: z.union([z.number(), z.boolean()]),
  status: z.enum(["placeholder", "confirmed"]),
  confirmedBy: z.string().optional(),
  confirmedOn: z.string().optional(),
  note: z.string().optional(),
});
export type BookSetting = z.infer<typeof BookSettingSchema>;

export const BookSchema = z.object({
  companyId: z.string().min(1),
  currency: z.string().min(1),
  fiscalStartMonth: z.number().int().min(1).max(12),
  status: z.enum(["active", "draft"]),
  settings: z.array(BookSettingSchema),
});
export type Book = z.infer<typeof BookSchema>;

export type AccountType = "asset" | "liability" | "equity" | "income" | "expense";
export type ChartAccount = { code: string; name: string; type: AccountType; normal: "debit" | "credit" };

const a = (code: string, name: string, type: AccountType): ChartAccount =>
  Object.freeze({
    code,
    name,
    type,
    // 4050 Sales returns is contra-income: it normally carries a debit.
    normal: type === "asset" || type === "expense" || code === "4050" ? ("debit" as const) : ("credit" as const),
  });

/** The starter chart, the same in every book (ADR-055). */
export const STARTER_CHART: readonly ChartAccount[] = Object.freeze([
  a("1100", "Bank", "asset"),
  a("1110", "Cash in transit", "asset"),
  a("1120", "Till cash", "asset"),
  a("1130", "Card/UPI clearing", "asset"),
  a("1140", "Gateway clearing", "asset"),
  a("1250", "IC receivable", "asset"),
  a("1300", "Inventory finished goods", "asset"),
  a("1310", "Inventory raw materials", "asset"),
  a("1320", "Goods in transit (SG)", "asset"),
  a("1400", "GST input", "asset"),
  a("1410", "Import IGST recoverable", "asset"),
  a("2000", "Trade payables", "liability"),
  a("2100", "GRNI", "liability"),
  a("2150", "Accrued freight", "liability"),
  a("2160", "Customs duty payable", "liability"),
  a("2200", "CGST output", "liability"),
  a("2210", "SGST output", "liability"),
  a("2220", "IGST output", "liability"),
  a("2300", "Customer advances", "liability"),
  a("2400", "Store credit liability", "liability"),
  a("2410", "Points liability", "liability"),
  a("2500", "IC payable", "liability"),
  a("3000", "Share capital", "equity"),
  a("3100", "Retained earnings", "equity"),
  a("4000", "Sales store", "income"),
  a("4010", "Sales online", "income"),
  a("4050", "Sales returns", "income"),
  a("4100", "IC sales", "income"),
  a("4200", "Penalty and claims income", "income"),
  a("4900", "Exchange gain", "income"),
  a("5000", "COGS", "expense"),
  a("5010", "IC cost of sales", "expense"),
  a("5100", "Purchase price variance", "expense"),
  a("6000", "Loyalty points expense", "expense"),
  a("6100", "Gateway fees", "expense"),
  a("6200", "Cash over/short", "expense"),
  a("6900", "Exchange loss", "expense"),
]);

/** The chart account for a code; refuses a code the chart does not have. */
export function account(code: string): ChartAccount {
  const found = STARTER_CHART.find((c) => c.code === code);
  if (!found) throw new Error(`Account ${code} is not in the chart.`);
  return found;
}

/** One sentence when nothing may be posted to this book, else undefined. */
export function bookProblem(book: Book): string | undefined {
  return book.status === "draft" ? "This book is not set up." : undefined;
}

/** Who may confirm a placeholder setting (the adviser.confirm action: finance, founder). */
const canConfirm = (user: Actor) => user.role === "finance" || user.role === "founder";

/** Confirms one setting with a note and a date; returns the new settings list. */
export function confirmSetting(
  book: Book,
  key: SettingKey,
  value: number | boolean,
  user: Actor,
  note: string,
  on: string,
): Result<{ settings: BookSetting[] }> {
  if (!canConfirm(user)) return { ok: false, error: "Only finance or the founder can confirm a setting." };
  if (!note.trim()) return { ok: false, error: "Say what the adviser confirmed." };
  if (!isRealDate(on)) return { ok: false, error: "Give the confirmation date as YYYY-MM-DD." };
  if (!SETTING_KEYS.includes(key)) return { ok: false, error: `${key} is not a book setting.` };
  if (key === "transferMarkupPct" && !(typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100))
    return { ok: false, error: "The transfer markup is a number from 0 to 100." };
  if (key === "importIgstRecoverable" && typeof value !== "boolean")
    return { ok: false, error: "Import IGST recoverable is yes or no." };
  const next: BookSetting = { key, value, status: "confirmed", confirmedBy: user.name, confirmedOn: on, note: note.trim() };
  const has = book.settings.some((s) => s.key === key);
  const settings = has ? book.settings.map((s) => (s.key === key ? next : s)) : [...book.settings, next];
  return { ok: true, patch: { settings } };
}
