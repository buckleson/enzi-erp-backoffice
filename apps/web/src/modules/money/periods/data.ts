import { can } from "@enzi/domain/access";
import { localToday } from "@enzi/domain/dates";
import type { Period } from "@enzi/domain/finance/calendar";
import { closeBlockers, reopenProblem, type CloseFacts } from "@enzi/domain/finance/periods";
import type { Ctx } from "@enzi/domain/procurement/requisition";

import { serial } from "../../making/tech-packs/data";
import { draftRepo, periodRepo } from "../data";
import { loadPostingData, pendingPostings, type PostingException } from "../posting";

const ALL = { pageSize: 10_000 } as const;
const within = (p: Period, companyId: string, date: string) => companyId === p.companyId && p.start <= date && date <= p.end;

export type CloseCheck = { blockers: string[]; exceptions: PostingException[] };

/** Reads everything fresh and says what still stops this period from closing. */
export async function closeCheck(periodId: string): Promise<CloseCheck> {
  const data = await loadPostingData();
  const period = data.periods.find((p) => p.id === periodId);
  if (!period) return { blockers: [`${periodId} does not exist.`], exceptions: [] };
  const pending = pendingPostings(data);
  const exceptions = pending.exceptions.filter((e) => e.companyId !== undefined && e.date !== undefined && within(period, e.companyId, e.date));
  const drafts = (await draftRepo.list(ALL)).items.filter((d) => within(period, d.companyId, d.date)).length;
  const unconfirmed = data.books.find((b) => b.companyId === period.companyId)?.settings.some((s) => s.status === "placeholder") ?? false;
  const facts: CloseFacts = {
    today: localToday(),
    pending: pending.drafts.filter((d) => within(period, d.companyId, d.date)).length,
    drafts,
    exceptions: exceptions.length,
    placeholders: unconfirmed ? data.journals.filter((j) => j.placeholder && within(period, j.companyId, j.date)).length : 0,
  };
  return { blockers: closeBlockers(period, data.periods, facts), exceptions };
}

export type ActionResult = { ok: true } | { ok: false; error: string };

/** Closes the period if nothing blocks it. Runs in the serial queue with fresh reads, so a double click closes once. */
export function closePeriod(periodId: string, ctx: Ctx): Promise<ActionResult> {
  return serial(async () => {
    if (!can(ctx.user, "period.close")) return { ok: false, error: "Only finance or the founder can close a period." };
    const period = (await periodRepo.list(ALL)).items.find((p) => p.id === periodId);
    if (!period) return { ok: false, error: `${periodId} does not exist.` };
    if (period.status === "closed") return { ok: false, error: `${periodId} is already closed.` };
    const { blockers } = await closeCheck(periodId);
    if (blockers.length > 0) return { ok: false, error: blockers.join(" ") };
    await periodRepo.update(periodId, { status: "closed", closedBy: ctx.user.id, closedAt: ctx.at });
    return { ok: true };
  });
}

/** Reopens a closed period with a reason and writes the history line. Founder only. */
export function reopenPeriod(periodId: string, reason: string, ctx: Ctx): Promise<ActionResult> {
  return serial(async () => {
    const all = (await periodRepo.list(ALL)).items;
    const period = all.find((p) => p.id === periodId);
    if (!period) return { ok: false, error: `${periodId} does not exist.` };
    const problem = reopenProblem(period, all, reason, ctx.user);
    if (problem) return { ok: false, error: problem };
    await periodRepo.update(periodId, {
      status: "open",
      closedBy: undefined,
      closedAt: undefined,
      reopens: [...period.reopens, { by: ctx.user.id, at: ctx.at, reason: reason.trim() }],
    });
    return { ok: true };
  });
}

