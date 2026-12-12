import { z } from "zod";
import { can, type Account } from "../access";
import { nextNumber } from "../masters";
import { isoDate, recordFields } from "../procurement/requisition";

export const CASE_KINDS = ["delivery", "product", "refund", "other"] as const;
export type CaseKind = (typeof CASE_KINDS)[number];
export const CASE_KIND_LABELS: Record<CaseKind, string> = { delivery: "Delivery", product: "Product", refund: "Refund", other: "Other" };

export const CaseNoteSchema = z.object({ at: z.string(), by: z.string(), text: z.string().min(1) });
export type CaseNote = z.infer<typeof CaseNoteSchema>;

/** A customer service case: one problem, one owner, one due date, closed with a resolution. */
export const CaseSchema = z.object({
  ...recordFields,
  number: z.string().regex(/^CS-\d{6}$/),
  customerId: z.string().min(1),
  orderId: z.string().min(1).optional(),
  kind: z.enum(CASE_KINDS),
  summary: z.string().min(1),
  ownerId: z.string().min(1),
  /** Local calendar date, YYYY-MM-DD. */
  dueDate: isoDate,
  status: z.enum(["open", "closed"]),
  notes: z.array(CaseNoteSchema),
  resolution: z.string().min(1).optional(),
  openedAt: z.string(),
  closedAt: z.string().optional(),
});
export type Case = z.infer<typeof CaseSchema>;

type Result<T> = { ok: true; value: T } | { ok: false; error: string };
const refuse = (error: string): { ok: false; error: string } => ({ ok: false, error });
const NOT_ALLOWED = "Only the founder or support can change customer cases.";

/** `date` (YYYY-MM-DD) plus whole calendar days. */
export function addDays(date: string, days: number): string {
  const d = new Date(`${date}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/** The first active support user, else the first active founder. */
export function defaultOwner(users: readonly Pick<Account, "id" | "role" | "status">[]): string | undefined {
  const active = users.filter((u) => u.status === "active");
  return (active.find((u) => u.role === "support") ?? active.find((u) => u.role === "founder"))?.id;
}

export interface OpenCaseInput {
  customerId: string;
  orderId?: string;
  kind: CaseKind;
  summary: string;
  ownerId?: string;
  dueDate?: string;
  users: readonly Pick<Account, "id" | "role" | "status">[];
  existingNumbers: readonly string[];
}

/** A new open case; the owner defaults to support (or the founder) and the due date to `today` + 2 days. `today` is a local YYYY-MM-DD. */
export function openCase(input: OpenCaseInput, user: Account, today: string, at: string = new Date().toISOString()): Result<Omit<Case, "id" | "createdAt" | "updatedAt">> {
  if (!can(user, "case.manage")) return refuse(NOT_ALLOWED);
  if (!input.customerId) return refuse("Choose the customer.");
  const summary = input.summary.trim();
  if (!summary) return refuse("Say what the case is about.");
  if (input.ownerId && !input.users.some((u) => u.id === input.ownerId && u.status === "active")) return refuse("Choose an active owner.");
  const ownerId = input.ownerId || defaultOwner(input.users);
  if (!ownerId) return refuse("There is nobody to own this case.");
  const dueDate = input.dueDate || addDays(today, 2);
  if (!isoDate.safeParse(dueDate).success) return refuse("Pick a due date.");
  return {
    ok: true,
    value: {
      number: nextNumber("CS", input.existingNumbers),
      customerId: input.customerId,
      ...(input.orderId ? { orderId: input.orderId } : {}),
      kind: input.kind,
      summary,
      ownerId,
      dueDate,
      status: "open",
      notes: [],
      openedAt: at,
    },
  };
}

/** The notes a case has after one more; closed cases take none. */
export function addNote(c: Pick<Case, "status" | "notes">, text: string, user: Account, at: string = new Date().toISOString()): Result<Pick<Case, "notes">> {
  if (!can(user, "case.manage")) return refuse(NOT_ALLOWED);
  if (c.status === "closed") return refuse("This case is closed.");
  const t = text.trim();
  if (!t) return refuse("Write the note first.");
  return { ok: true, value: { notes: [...c.notes, { at, by: user.name, text: t }] } };
}

/** What to save to close a case; the resolution is required. */
export function closeCase(c: Pick<Case, "status">, resolution: string, user: Account, at: string = new Date().toISOString()): Result<Pick<Case, "status" | "resolution" | "closedAt">> {
  if (!can(user, "case.manage")) return refuse(NOT_ALLOWED);
  if (c.status === "closed") return refuse("This case is already closed.");
  const r = resolution.trim();
  if (!r) return refuse("Say how the case was resolved.");
  return { ok: true, value: { status: "closed", resolution: r, closedAt: at } };
}

/** Open and past its due date (the due day itself is not overdue). `today` is a local YYYY-MM-DD. */
export const isOverdue = (c: Pick<Case, "status" | "dueDate">, today: string) => c.status === "open" && c.dueDate < today;
