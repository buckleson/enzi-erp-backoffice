# 05. Epic workflow (BMAD, step by step)

## Step 0: Before the epic
- Read the epic's row in `docs/bmad/initiative-back-office.md` §4, and the founder answers in §5.
- Read the ADRs that touch its area.
- Check `main` for anything new in that area: `git fetch upstream && git log upstream/main --oneline -- <paths>`.
- Board: add the epic with a single row, "ENN research [.]".

## Step 1: Research (Sonnet `lean-explorer`, read-only)
Brief it to read the sources in this order and write `docs/benchmark/research/<epic>-research.md`:
1. **Ginesys** (ENZI's incumbent; this is the feature checklist): `docs/benchmark/census/ginesys/` (notes from the demo videos) and the gap matrix in `docs/benchmark/census/`.
2. **The census for the module:** `docs/benchmark/census/<module>.md` (finance.md, production.md and so on) and `docs/procurement-gap-audit.md` for buying.
3. **ENZI-ERP-V1** (`Cloudspears-Nik/ENZI-ERP-V1`): what the past reviews already mined (`docs/benchmark/census/enzi-erp-v1-review*.md`), then its requirement docs (`docs/requirements/<area>/frd.md`, `brd.md`) and code for this epic. List the rules as RULE-ids and the TypeScript functions worth lifting. If your account cannot read that repo, say so on your board, and the main agent sends extracts through your inbox.
4. **Bigcapital** (finance and payables epics): `docs/benchmark/census/bigcapital/`. Code may be ported under ADR-074.
5. **What we already have:** the code graph or Grep over `packages/domain/src` and `apps/web/src/modules/<area>`. List what exists, so nothing is built twice.

The research file holds:
- what each source does;
- a table of item / source path / take / adapt / ignore;
- the rules to port, with worked examples;
- a list of conflicts with our ADRs.

It uses no real personal names.

## Step 2: Epic doc (Opus `lean-planner`)
Brief the planner with the research file and this shape, modelled on `docs/bmad/epics/e16-stage-list-multilevel-bom.md` and `e11-suggested-buys.md`.

`docs/bmad/epics/eNN-<slug>.md` has these sections:
1. Goal and scope, including what is out of scope (YAGNI).
2. Rules: numbered R1… with exact sentences for every refusal and history line, worked number examples, and demo defaults (D1…) where the founder hasn't decided.
3. Data: new or changed schemas, localStorage keys, seed additions, migration of old records.
4. Screens: route, components from `@enzi/ui`, exact labels, ids for tests, empty states.
5. Stories: ENN.1…, each with size S/M/L, files (≤5 with line ranges), AC numbered, verify command and dependencies.
6. Waves: which stories run in parallel (at most 2 developers), with file ownership (no file in two queues).
7. Spec changes: existing tests that must change, with file:line and the new value.
8. Founder questions.
9. Retrospective (filled in at the end).

If the planner's file comes back empty, write it yourself from its message.

Add the stories to your board as `[ ]`. Add ADRs from your range when you decide something that isn't obvious from the code.

## Step 3: Build (the per-story flow in 01 §4)
- **Order:** domain stories first (pure functions plus tests), then seeds, then screens, then e2e.
- **Domain stories:** tests live next to the code (`*.test.ts`), and the test writer adds `*.edge.test.ts`.
- **Screen stories:** Testing Library tests, accessible names (labels, roles), no raw HTML styling.
- **Seed stories:** pin counts and key numbers in a seed test, and list the spec changes they cause.
- **Last story:** an e2e spec `apps/web/e2e/eNN-<slug>.spec.ts` (happy paths) plus `.edge.spec.ts` (refusals, permissions, empty states).

## Step 4: Epic gate (your Haiku runner)
1. Domain and ui tests: full run.
2. Web: the chunks your epic touches. All 6 chunks if you touched seeds, the menu, shared domain code or permissions.
3. Lint and typecheck: everything.
4. The epic's e2e, plus the existing e2e specs of the module.

Then open the PR (03 §5) and post "ready for review" (04 §7).

## Step 5: After review
- **Findings:** fix them through the normal fix round, amend the story commit, push, and post "fixed".
- **Merged:**
  1. Write the retrospective in the epic doc.
  2. Rewrite your hand-off.
  3. Start the next epic at Step 0.
- **Approval:** the founder approves in the main session. You'll see "Founder approved ENN" in your inbox.
