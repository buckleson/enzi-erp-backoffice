import { z } from "zod";
import { localToday } from "../dates";
import { type Count } from "./count";

export const WEEKDAY_LABELS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"] as const;

export const CountPlanSchema = z.object({
  id: z.string().min(1),
  locationId: z.string().min(1),
  /** The whole place, or the zones to count. */
  scope: z.union([z.literal("full"), z.array(z.string().min(1)).min(1)]),
  /** weekday: 1 = Monday … 7 = Sunday. A quarterly plan is due on the first day of each quarter. */
  frequency: z.discriminatedUnion("kind", [z.object({ kind: z.literal("weekly"), weekday: z.number().int().min(1).max(7) }), z.object({ kind: z.literal("quarterly") })]),
  counterId: z.string().min(1),
  active: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});
export type CountPlan = z.infer<typeof CountPlanSchema>;
export type CountPlanDraft = Pick<CountPlan, "locationId" | "scope" | "frequency" | "counterId">;

const parse = (day: string) => {
  const [y, m, d] = day.split("-").map(Number);
  return new Date(y, m - 1, d);
};

/** The most recent due date on or before `today` (local YYYY-MM-DD). */
export function latestDue(p: Pick<CountPlan, "frequency">, today: string): string {
  const t = parse(today);
  if (p.frequency.kind === "quarterly") return localToday(new Date(t.getFullYear(), Math.floor(t.getMonth() / 3) * 3, 1));
  const iso = t.getDay() === 0 ? 7 : t.getDay();
  return localToday(new Date(t.getFullYear(), t.getMonth(), t.getDate() - ((iso - p.frequency.weekday + 7) % 7)));
}

/** The first due date strictly after `today`. */
export function nextDue(p: Pick<CountPlan, "frequency">, today: string): string {
  const t = parse(today);
  const tomorrow = localToday(new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1));
  const l = latestDue(p, tomorrow);
  if (l === tomorrow) return l;
  const x = parse(l);
  return localToday(p.frequency.kind === "quarterly" ? new Date(x.getFullYear(), x.getMonth() + 3, 1) : new Date(x.getFullYear(), x.getMonth(), x.getDate() + 7));
}

/** The date to create a count for now: the latest due date up to today, unless a count for it (or a later one) already exists. */
export function dueNow(p: Pick<CountPlan, "frequency" | "active">, lastCreated: string | undefined, today: string): string | undefined {
  if (!p.active) return undefined;
  const d = latestDue(p, today);
  return lastCreated === undefined || d > lastCreated ? d : undefined;
}

/** The count a plan asks for on a due date. */
export const countFromPlan = (p: CountPlan, dueDate: string): Pick<Count, "type" | "locationId" | "zones" | "bins" | "dueDate" | "counterId" | "planId" | "createdBy"> => ({
  type: p.scope === "full" ? "full" : "section",
  locationId: p.locationId,
  zones: p.scope === "full" ? [] : p.scope,
  bins: [],
  dueDate,
  counterId: p.counterId,
  planId: p.id,
  createdBy: "system",
});

/** Sentences for what is wrong with a plan. */
export function countPlanProblems(p: { locationId: string; scope: CountPlan["scope"] | []; frequency: { kind: string; weekday?: number }; counterId: string }): string[] {
  const out: string[] = [];
  if (!p.locationId) out.push("Choose the place to count.");
  if (p.frequency.kind === "weekly") {
    if (!Number.isInteger(p.frequency.weekday) || p.frequency.weekday! < 1 || p.frequency.weekday! > 7) out.push("Choose the weekday.");
    if (p.scope === "full" || p.scope.length === 0) out.push("Choose at least one zone for a weekly section count.");
  }
  if (!p.counterId) out.push("Choose who counts.");
  return out;
}
