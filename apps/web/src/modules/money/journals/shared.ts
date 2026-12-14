import type { Journal, JournalLine } from "@enzi/domain/finance/journal";

import type { RecordKind } from "@/src/shell/links";

export const COMPANY_IDS = ["co-sg", "co-in"] as const;
export const sumDebit = (lines: readonly JournalLine[]) => lines.reduce((n, l) => n + l.debit, 0);
export const sumCredit = (lines: readonly JournalLine[]) => lines.reduce((n, l) => n + l.credit, 0);

/** Source types whose record has a screen of its own. */
const SOURCE_KINDS: Record<string, RecordKind> = {
  receipt: "receipts",
  "supplier-invoice": "invoices",
  "landed-cost": "landed-costs",
  "credit-note": "credit-notes",
  "till-close": "till-sessions",
};
export const sourceKind = (j: Pick<Journal, "source">): RecordKind | undefined => (j.source === "manual" ? undefined : SOURCE_KINDS[j.source.type]);
export const sourceLabel = (j: Pick<Journal, "source">) => (j.source === "manual" ? "Manual" : j.source.type);
