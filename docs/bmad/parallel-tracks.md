# Parallel tracks for the back-office initiative (2026-12-18)

> **Update (2026-12-18, ADR-073 addendum 1):** tracks F, I and B now run in sessions on other machines and accounts (cloud and the team laptop, GitHub `buckleson`). Their instructions are the kit in `docs/tracks/` (start at `docs/tracks/README.md`). That kit replaces §4 and §5 below: tracks push `track/*` branches and open one PR per epic, the main agent verifies and merges, and messages go through boards and inboxes. §1–§3 and §6–§7 still apply.

Founder decision (voice, 2026-12-18): work the modules that can run in parallel at the same time, one Opus orchestrator per track, Sonnet developers, Opus test writers, Haiku test runners. Recorded as ADR-073. Everything in CLAUDE.md R1–R10 still holds inside each track; this file only adds the rules for running tracks side by side.

## 1. What can run in parallel

Epics from `docs/bmad/initiative-back-office.md` §4. Done: E1, E8, E11. E27 is N/R. E16 is in progress on main (Production track).

| Track | Session | Epics, in order | Why this order | Needs from other tracks |
|---|---|---|---|---|
| **P — Production + Sales** (this session, main checkout) | main orchestrator | E16 (finish) → E17 → E18 → E19 → E25 → E26 → E29 last | E17 needs E11 + E16; E18 needs E16; E19 needs E8 + E18; E25 needs E18; E29 storefront last (founder rule) | none |
| **F — Finance** | `track-finance` | E3 → E9 → E23 → E22 → E24 → E20 | E3 first (GSTIN/site settings, also unblocks E21); E9 and E23 need E8 (done); E22 reports read the new data; E24 controls last; E20 TDS needs E10 from track B | E20 waits for E10 merged on main |
| **I — Inventory** | `track-inventory` | E2 → E4 → E5 → E6 → E7 | all need only E1 (done); E2 tax master first because E4–E7 forms show HSN/tax | none |
| **B — Procurement + Warehouse** | `track-buying` | E10 → E12 → E14 → E28 → E13 → E21 | E10 supplier KYC/MSME first (feeds E20 in track F); E12 needs E1; E14 and E13 need E8 (done); E28 needs E11 (done); E21 needs E3 from track F | E21 waits for E3 merged on main |

Not parallel, on purpose: E17/E18/E19 (one chain on the production order), E13 vs E14 (same Money bill screens, same track), E25/E26 (same order and receivables screens).

## 2. Who does what in each track

- **Track orchestrator (Opus, the track's session):** reads this file, CLAUDE.md, `hand-off.md`, `todo.md`, the ADR log and the initiative; runs the BMAD steps per epic; briefs, rules on findings, merges, keeps its own board and hand-off.
- **Research before each epic** (memory rule): one `lean-explorer` (Sonnet) reads Ginesys notes (`docs/benchmark/census/ginesys/`), the benchmark, and the ENZI-ERP-V1 repo (`gh` as `vjk7989`, repo `Cloudspears-Nik/ENZI-ERP-V1`, read-only; reviews in `docs/benchmark/census/enzi-erp-v1-review*.md`). Output: `docs/benchmark/research/<epic>-research.md`.
- **Epic inception:** `lean-planner` (Opus) writes `docs/bmad/epics/<epic>.md` (rules, stories with AC, verify commands, waves, file ownership, spec changes), same shape as `e16-stage-list-multilevel-bom.md`. The orchestrator writes the file with the Write tool if the planner's file comes back empty.
- **Build per story (R2, no step skipped):** Sonnet `lean-developer` in its own Worktrunk worktree → Opus `lean-test-writer` edge tests from diff + AC only → Haiku `lean-test-runner` full checks → commit → merge → board.
- **Fable** only for the cases in R1 (design forks, visual judgement, a bug that survived a fix round).
- **At most 2 developers per track** at once (4 sessions share one PC: 16 cores, 15 GB).

## 3. Shared-machine rules (every track)

1. **One heavy run on the whole PC at a time.** A heavy run is any full or folder-wide vitest run, `turbo typecheck --force`, e2e or `build:pages`. Take the lock first, release it after:
   - take: `until mkdir /g/enzi-locks/heavy 2>/dev/null; do sleep 30; done; echo "<track> <story> $(date)" > /g/enzi-locks/heavy/owner`
   - release: `rm -rf /g/enzi-locks/heavy`
   - Single-file test runs by developers and test writers do not need the lock, but always use `nice -n 19` and `--maxWorkers=1`.
   - A lock older than 60 minutes with no live vitest/playwright process of its owner may be removed; write a line in your hand-off when you do.
2. Runners kill only processes they started. Never kill another track's process.
3. Logs: `C:\Users\vijay\AppData\Local\Temp\claude\s\629899816019\scratchpad\runs\<track>-<story>-NN-*.log`, fresh file per command.
4. `gh auth switch -u vjk7989` before any push (another account sometimes becomes active).

## 4. Merging to main without a shared checkout

Tracks never use the main checkout `G:\enzi-erp-backoffice` (track P owns it). Developer worktrees are cut from the remote: `git fetch origin && wt switch --create <id>-<slug> --base origin/main --no-cd --no-hooks --format json` (worktrees land beside the repo as `G:\enzi-erp-backoffice.<branch>`; prefix branches with the track letter, e.g. `f-e3-1-company`). New worktrees need `pnpm install --frozen-lockfile --offline`. Each track merges from its own worktree:

1. Story green in its worktree → commit (one story = one commit, files staged by name, no attribution lines).
2. `git fetch origin && git rebase origin/main`. On conflict: resolve keeping both sides' intent; if unsure, stop and ask the track orchestrator.
3. If the rebase brought in other tracks' commits, rerun the story's verify plus the shared pins (below) under the heavy lock.
4. `git push origin HEAD:main`. Rejected (someone pushed first) → back to step 2.
5. Never force-push main. Never push another track's branch.

**Shared pins that other tracks may break (check after every rebase):**
- menu counts: `apps/web/src/shell/nav.test.ts`, `sidebar.test.tsx` (a new menu item changes them; the second track to merge updates the count);
- seed counts: `apps/web/src/data/seed/seed.test.ts` and any `*seed*.edge.test.ts` that counts records;
- `packages/domain/src/index.ts` exports (append only, keep sorted blocks);
- permissions list and role tests (`can()` / roles);
- localStorage keys `enzi:v1:*` (a new repo uses a new key; never reuse one).

Count changes caused by another track are spec changes owned by the test writer of the track that merges second.

## 5. Docs per track (to avoid conflicts on shared files)

| Doc | Rule |
|---|---|
| Board | `docs/tracks/<track>.md`: Agents now / Kanban / Done, updated, committed and pushed on every agent start and finish. Track P keeps `todo.md`; the main orchestrator copies a one-line status per track into `todo.md` at each epic end. |
| ADRs | append to `architecture-record-document.md`, numbers reserved per track so they never collide: P 073–099, F 100–129, I 130–159, B 160–189. Rebase conflicts in this file: keep both blocks. |
| Hand-off | `docs/tracks/<track>-hand-off.md`, rewritten at each epic end and before context runs out. |
| Epic docs | `docs/bmad/epics/eNN-*.md`, one per epic, owned by its track. |

## 6. Founder review

- Tracks do not publish to gh-pages. At each epic end the track posts "ready for review" in its board, and the main orchestrator publishes main (one publish can carry several epics) and asks the founder.
- The founder may approve epics in any order; an epic is `[x]` only after approval.
- Founder questions from an epic go in that epic's doc, section "Founder questions", and are listed in the track's board.

## 7. Stop rules

- Red test → stop that story's related work, fix plan, same developer fixes, Haiku re-runs. Two failed rounds → ask the founder (through this session's user).
- Never install a tool, run an init, or add an MCP or dependency without the founder's OK (new dependency = ADR).
- No secrets, no `.env` reads, no real personal names in seeds or the public repo.
