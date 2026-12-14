import { can } from "../access";
import { isRealDate } from "../dates";
import type { Actor } from "../procurement/requisition";
import { periodOf, type Period } from "./calendar";

export type CloseFacts = {
  /** Local date today, YYYY-MM-DD. */
  today: string;
  /** Source events in the period not yet posted. */
  pending: number;
  /** Draft journals dated in the period. */
  drafts: number;
  /** Open posting exceptions in the period. */
  exceptions: number;
  /** Placeholder journals in the period while a setting is still unconfirmed. */
  placeholders: number;
};

const plural = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Plain sentences saying why this period cannot close; empty when it can. */
export function closeBlockers(period: Period, all: readonly Period[], facts: CloseFacts): string[] {
  const out: string[] = [];
  for (const p of all) {
    if (p.companyId === period.companyId && p.start < period.start && p.status !== "closed") {
      out.push(`Close ${p.id} first; it is still open.`);
    }
  }
  if (facts.today <= period.end) out.push(`${period.id} has not ended; it ends on ${period.end}.`);
  if (facts.pending > 0) out.push(`${plural(facts.pending, "source event is", "source events are")} not posted yet.`);
  if (facts.drafts > 0) out.push(`${plural(facts.drafts, "draft journal is", "draft journals are")} still unposted.`);
  if (facts.exceptions > 0) out.push(`${plural(facts.exceptions, "posting exception is", "posting exceptions are")} still open.`);
  if (facts.placeholders > 0) out.push(`${plural(facts.placeholders, "journal uses", "journals use")} a setting the adviser has not confirmed.`);
  return out;
}

/** One sentence when the period cannot be reopened, else undefined. Reopening is for the founder. */
export function reopenProblem(period: Period, all: readonly Period[], reason: string, user: Actor): string | undefined {
  if (!can(user, "period.reopen")) return "Only the founder can reopen a period.";
  if (period.status !== "closed") return `${period.id} is not closed.`;
  if (!reason.trim()) return "Say why the period is being reopened.";
  const later = all.find((p) => p.companyId === period.companyId && p.start > period.start && p.status === "closed");
  if (later) return `${later.id} is closed after it; reopen that one first.`;
  return undefined;
}

/** One sentence when a posting on `date` is refused, else undefined. */
export function postingRefusal(periods: readonly Period[], companyId: string, date: string): string | undefined {
  if (!isRealDate(date)) return "Give the posting date as YYYY-MM-DD.";
  const p = periodOf(periods.filter((x) => x.companyId === companyId), date);
  if (!p) return `No period covers ${date}.`;
  if (p.status === "closed") return `${p.id} is closed; nothing can be posted on ${date}.`;
  return undefined;
}
