import { z } from "zod";

export const STAGE_MODES = ["in-house", "job-work"] as const;

const STAGE_NAME = /^[a-z][a-z0-9 -]{0,29}$/;
const MAX_STAGES = 10;

export const StageDefSchema = z.object({
  name: z.string().regex(STAGE_NAME),
  mode: z.enum(STAGE_MODES),
  /** Standard minutes; stored and shown, not costed. */
  minutes: z.number().positive().finite().optional(),
});
export type StageDef = z.infer<typeof StageDefSchema>;

export const STANDARD_STAGES: readonly Readonly<StageDef>[] = Object.freeze(
  ["cut", "stitch", "finish", "pack"].map((name) => Object.freeze({ name, mode: "in-house" as const })),
);

/** The stage name with its first letter capitalised. */
export function stageLabel(name: string): string {
  return name.charAt(0).toUpperCase() + name.slice(1);
}

/** The stage list of a style or an order; absent means Standard. */
export function stagesOf(x: { stages?: readonly StageDef[] }): readonly Readonly<StageDef>[] {
  return x.stages ?? STANDARD_STAGES;
}

export function isStandard(list: readonly StageDef[]): boolean {
  return (
    list.length === STANDARD_STAGES.length &&
    list.every((s, i) => s.name === STANDARD_STAGES[i].name && s.mode === STANDARD_STAGES[i].mode && s.minutes === undefined)
  );
}

/** Plain sentences for everything wrong with a stage list; empty when it is fine. */
export function stageListProblems(list: readonly StageDef[]): string[] {
  if (list.length === 0) return ["Add at least one stage."];
  const problems: string[] = [];
  if (list.length > MAX_STAGES) problems.push("A stage list can have at most 10 stages.");
  const seen = new Set<string>();
  const twice = new Set<string>();
  for (const s of list) {
    if (!STAGE_NAME.test(s.name)) {
      problems.push("Stage names use lower-case letters, digits, spaces and hyphens, and start with a letter.");
      continue;
    }
    if (s.name === "final") problems.push("final is kept for the final inspection; choose another name.");
    if (seen.has(s.name) && !twice.has(s.name)) {
      twice.add(s.name);
      problems.push(`${stageLabel(s.name)} is in the list twice.`);
    }
    seen.add(s.name);
    if (s.minutes !== undefined && !(Number.isFinite(s.minutes) && s.minutes > 0)) {
      problems.push(`Standard minutes for ${stageLabel(s.name)} must be above 0.`);
    }
  }
  return [...new Set(problems)];
}

export type StageListKey = "standard" | "alternate";
export type StyleStageList = { key: StageListKey; name: string; stages: readonly Readonly<StageDef>[] };
type StyleStages = { stages?: readonly StageDef[]; altStages?: { name: string; stages: readonly StageDef[] } };

/** The lists an order of this style can pick from: Standard first, then the alternate if any. */
export function styleStageLists(style: StyleStages): StyleStageList[] {
  const lists: StyleStageList[] = [{ key: "standard", name: "Standard", stages: stagesOf(style) }];
  if (style.altStages) lists.push({ key: "alternate", name: style.altStages.name, stages: style.altStages.stages });
  return lists;
}

export function styleStageProblems(style: StyleStages): string[] {
  const problems = styleStageLists(style).flatMap((l) => stageListProblems(l.stages));
  if (style.altStages) {
    const alt = style.altStages.name.trim();
    if (alt.length < 1 || alt.length > 40) problems.push("Name the alternate list in 1 to 40 characters.");
    else if (alt.toLowerCase() === "standard") problems.push("The alternate list needs a name other than Standard.");
  }
  return [...new Set(problems)];
}
