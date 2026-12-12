"use client";

import { ValidationError } from "@enzi/domain";
import {
  CountSchema,
  approvalMovements,
  canCountAt,
  canMoveCount,
  isComplete,
  countLineKey,
  nextCountNumber,
  recountDraft,
  snapshot,
  type Count,
  type CountLine,
} from "@enzi/domain/stock/count";
import { CountPlanSchema, countFromPlan, dueNow, type CountPlan } from "@enzi/domain/stock/count-plan";
import { localToday } from "@enzi/domain/dates";
import { readUsers } from "@/src/data/users";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";
import { createEntityHooks } from "@/src/data/entity-hooks";
import { createLocalRepository } from "@/src/data/local-store";
import seed from "@/src/data/seed/stock/counts.json";
import planSeed from "@/src/data/seed/stock/count-plans.json";
import { MOVEMENTS_KEY, ledgerRepo } from "../ledger/data";

export const ALL = { pageSize: 10_000 } as const;

export const countRepo = createLocalRepository<Count>({
  name: "stock-counts",
  schema: CountSchema,
  seed: seed as never,
  version: 1,
  idPrefix: "cnt",
});
export const countHooks = createEntityHooks("stock-counts", countRepo);

export const countPlanRepo = createLocalRepository<CountPlan>({
  name: "count-plans",
  schema: CountPlanSchema,
  seed: planSeed as never,
  version: 1,
  idPrefix: "cpl",
});
export const countPlanHooks = createEntityHooks("count-plans", countPlanRepo);

export type NewCount = Pick<Count, "type" | "locationId" | "zones" | "bins" | "dueDate" | "counterId" | "createdBy">;

let queue: Promise<unknown> = Promise.resolve(); // decisions run one at a time, each re-reading the count, so nothing posts twice
const serial = <R>(fn: () => Promise<R>): Promise<R> => {
  const result = queue.then(fn);
  queue = result.catch(() => undefined);
  return result;
};

const load = async (id: string): Promise<Count> => {
  const c = await countRepo.get(id);
  if (!c) throw new ValidationError({ _: ["We could not find this count."] });
  return c;
};

const move = (c: Count, to: Count["status"]) => {
  if (c.status === to) throw new ValidationError({ _: [`This count was already ${to}.`] });
  if (!canMoveCount(c.status, to)) throw new ValidationError({ _: [`A count that is ${c.status} cannot become ${to}.`] });
};

export async function planCount(input: NewCount): Promise<Count> {
  const existing = (await countRepo.list(ALL)).items;
  return countRepo.create({ ...input, status: "planned", lines: [], number: nextCountNumber(existing.map((c) => c.number)) });
}

/** Who counts a planned count: the plan's counter, else the first active person who may count there, else the founder. */
function counterFor(counterId: string, locationId: string): { counterId: string; note?: string } {
  const users = readUsers();
  if (users.some((u) => u.id === counterId && u.status === "active")) return { counterId };
  const other = users.find((u) => u.status === "active" && canCountAt(u, locationId)) ?? users.find((u) => u.status === "active" && u.role === "founder");
  const was = users.find((u) => u.id === counterId)?.name ?? counterId;
  return { counterId: other?.id ?? counterId, note: `Counter changed: ${was} is not active` };
}

/**
 * Creates the planned count for every active plan whose latest due date has no count yet. The id is fixed per plan and due date, so a
 * second tab or run cannot make a duplicate: the repository refuses it and it counts as already there. Returns how many were created.
 */
export const ensurePlannedCounts = (today: string = localToday()): Promise<number> =>
  serial(async () => {
    let made = 0;
    for (const p of (await countPlanRepo.list(ALL)).items) {
      const counts = (await countRepo.list(ALL)).items;
      const last = counts.filter((c) => c.planId === p.id).map((c) => c.dueDate).sort().at(-1);
      const due = dueNow(p, last, today);
      if (!due) continue;
      const draft = { ...countFromPlan(p, due), ...counterFor(p.counterId, p.locationId), status: "planned" as const, lines: [] };
      const fresh = (await countRepo.list(ALL)).items;
      let made1: Count;
      try {
        made1 = await countRepo.createWithId(`cnt-plan-${p.id}-${due}`, { ...draft, number: nextCountNumber(fresh.map((c) => c.number)) });
      } catch {
        continue; // another tab made it first
      }
      const all = (await countRepo.list(ALL)).items;
      if (all.some((c) => c.id !== made1.id && c.number === made1.number && c.id < made1.id)) {
        await countRepo.update(made1.id, { number: nextCountNumber(all.map((c) => c.number)) });
      }
      made++;
    }
    return made;
  });

/** On the counts page: makes any counts that plans have come due for, then refreshes the list. */
export function useEnsurePlannedCounts() {
  const qc = useQueryClient();
  useEffect(() => {
    void ensurePlannedCounts().then((n) => {
      if (n > 0) qc.invalidateQueries({ queryKey: ["stock-counts"] });
    });
  }, [qc]);
}

/** Freezes the expected quantities from the ledger at this moment. */
export async function startCount(id: string, placeBins: { code: string; zone: string }[]): Promise<Count> {
  const c = await load(id);
  move(c, "counting");
  const snap = snapshot(c, (await ledgerRepo.list(ALL)).items, new Date().toISOString(), placeBins);
  return countRepo.update(id, { status: "counting", ...snap });
}

export async function saveCounted(id: string, lines: CountLine[]): Promise<Count> {
  const c = await load(id);
  if (c.status !== "counting") throw new ValidationError({ _: ["Only a count in progress can be filled in."] });
  return countRepo.update(id, { lines });
}

/**
 * Writes what a handheld session counted. The count is re-read first, and only the lines of the bins visited in the session change;
 * a line in a visited bin that was never scanned is counted as 0. Lines in other bins are left as they are.
 */
export const saveVisited = (id: string, session: CountLine[], visited: string[]): Promise<Count> => serial(() => saveVisitedNow(id, session, visited));

async function saveVisitedNow(id: string, session: CountLine[], visited: string[]): Promise<Count> {
  const c = await load(id);
  if (c.status !== "counting") throw new ValidationError({ _: ["Only a count in progress can be filled in."] });
  const mine = (l: CountLine) => visited.includes(l.binId ?? "");
  const mineNow = session.filter(mine);
  const merged = c.lines.map((l) => (mine(l) ? { ...l, counted: mineNow.find((s) => countLineKey(s) === countLineKey(l))?.counted ?? 0 } : l));
  const added = mineNow.filter((s) => !c.lines.some((l) => countLineKey(l) === countLineKey(s))).map((s) => ({ ...s, counted: s.counted ?? 0 }));
  return countRepo.update(id, { lines: [...merged, ...added] });
}

export async function submitCount(id: string, lines: CountLine[]): Promise<Count> {
  const c = await load(id);
  move(c, "submitted");
  if (!isComplete({ lines })) throw new ValidationError({ _: ["Enter a counted quantity on every line before submitting."] });
  return countRepo.update(id, { lines, status: "submitted", submittedAt: new Date().toISOString() });
}

export async function startReview(id: string): Promise<Count> {
  const c = await load(id);
  move(c, "review");
  return countRepo.update(id, { status: "review" });
}

/** One count-correction per differing line, then the count is approved. */
export const approveCount = (id: string, by: { id: string; name: string }): Promise<Count> => serial(() => approve(id, by));

async function approve(id: string, by: { id: string; name: string }): Promise<Count> {
  const c = await load(id);
  move(c, "approved");
  const at = new Date().toISOString();
  const batch = approvalMovements(c, by.name, at);
  if (batch.length > 0) await ledgerRepo.append(batch);
  return countRepo.update(id, { status: "approved", decidedAt: at, decidedBy: by.id });
}

/** Sends the chosen lines back as a new count; nothing is posted. */
export const requestRecount = (id: string, keys: string[], by: { id: string }): Promise<Count> => serial(() => recount(id, keys, by));

async function recount(id: string, keys: string[], by: { id: string }): Promise<Count> {
  const c = await load(id);
  move(c, "recount-requested");
  if (!c.lines.some((l) => keys.includes(countLineKey(l)))) throw new ValidationError({ _: ["Choose at least one line to count again."] });
  const existing = (await countRepo.list(ALL)).items;
  const child = await countRepo.create(
    recountDraft(c, keys, { dueDate: localToday(), number: nextCountNumber(existing.map((x) => x.number)), createdBy: by.id }),
  );
  await countRepo.update(id, { status: "recount-requested", decidedAt: new Date().toISOString(), decidedBy: by.id, recountId: child.id });
  return child;
}

/** Cancelling writes nothing to the ledger. */
export const cancelCount = (id: string): Promise<Count> => serial(() => cancel(id));

async function cancel(id: string): Promise<Count> {
  const c = await load(id);
  move(c, "cancelled");
  return countRepo.update(id, { status: "cancelled" });
}

/** One mutation hook for the count actions; every one refreshes counts and, for approvals, balances. */
export function useCountAction<A, R>(fn: (arg: A) => Promise<R>) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: fn,
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ["stock-counts"] });
      qc.invalidateQueries({ queryKey: [MOVEMENTS_KEY] });
    },
  });
}

export const countHref = (id: string) => `/stock/counts/view?id=${encodeURIComponent(id)}`;
