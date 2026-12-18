# How to run the lean agent pipeline

## Start it
- **Full pipeline (recommended for multi-file work):** open a terminal in the project folder and run `claude --agent lean-orchestrator`. Then describe the goal, for example "Plan and build PERF-2b; show me the plan first".
- **From a normal session:** say "orchestrate this" or "run the pipeline", or type `/lean-agent-pipeline`.
- **The skill is global** (`~/.claude/skills/lean-agent-pipeline`, `~/.claude/agents/lean-*.md`), so it works in every project. The project's CLAUDE.md still wins for project facts (paths, gates, safety).

## What happens (in order)
1. **Start:** the orchestrator (Opus) reads the hand-off → todo → ADRs. It runs `scripts/resources.py` (CPU/RAM/GPU → 3–5 developers), checks which tools exist (installs nothing), and checks that the graphs are fresh.
2. **Plan:** the planner (Opus) splits the goal into sub-tasks. Each sub-task has ≤5 files, its own acceptance criteria, an exact verify command, a size and dependencies. Tasks that share a file go to one developer; the load is balanced by points. The scribe (Sonnet) writes the todo and the ADRs before anyone codes.
3. **Isolate:** with two or more writers in one repo, the orchestrator gives each its own worktree: `wt switch --create <branch> --no-cd --no-hooks --format json`, then fills the submodules.
4. **Build:** the developers (Sonnet, `lean-developer`) code the smallest change (YAGNI). They find code with the code graph → Grep → line reads.
5. **Test:** the test writer (Opus) gets only the diff and the AC and writes edge-case tests. The test runner (Haiku) runs verify → new tests → gate, one at a time, and returns a short summary.
6. **Green:** the orchestrator checks the result itself, commits one sub-task per commit, and runs `wt merge main --yes --no-hooks`. The scribe marks the task `[x]`.
7. **Red:** only the related tasks stop. The orchestrator (Opus) writes a fix plan, and the developer that wrote the code fixes it (SendMessage). After two failed rounds, you are asked.
8. **Docs:** the scribe keeps the todo, the ADRs and the hand-off current, and checks each agent's tool log and model.

## What the tests proved (2026-11-10)
| Question | Result |
|---|---|
| Does the skill help? | Paper tests: 92–100 % with the skill vs 75 % without |
| Cheapest way to find code | code graph → Grep → line reads: 20–21k tokens, same 10/10 accuracy |
| Role agent vs general agent | 20k vs 72–92k tokens for the same 10/10 answer |
| headroom only / graft only | 10/10, about 78k tokens: no saving; silent failure modes |
| graphify on 500k lines | `query` failed 3/3; `explain`/`path` work; a stale graph gives wrong lines |
| Model for coding lookups | Sonnet 21k / 24 s; Opus 25k / 44 s; Haiku 30k / 49 s, all 10/10 |
| Worktrunk | clean one-commit-per-task merges in about 3 s; the shared folder mixed both diffs |

## Real pilot (2026-11-10, h0x-ade-app, PERF-3-APP + APP-CI-ZIGCACHE)
- Two draft PRs in about 1 h 15 min: vjk7989/h0x-ADE-app#56 (CI 4/4 green) and #57 (local gate 621 tests green).
- The Opus test writer, given only the diff and the AC, found a real bug. One fix round by the same developer cost 2.8k tokens and 78 s.
- Cost per role: planner 114k, test writer 76k, dev-1 49k, dev-2 17k, Haiku runner 15k, scribe ~30k per resume.
- The fixes from the pilot are now in the skill: the CI-gated/approval variant, the "graph skipped" reason, non-Rust files start at Grep, the planner budget plus explorer, scribe batching, the test-writer harness check, and no `git add -A`.

## Rules that save the most tokens
0. **Map once, hand down lines.** The planner/explorer find exact `file:line` ranges once; developers then skip discovery (17k tokens for a developer with exact lines).
1. Spawn the `lean-*` role agents, never a general-purpose agent.
2. Name the first tool in each brief (usually the code graph).
3. Keep graphs fresh. Refresh after merges, before a session of lookups.
4. Long output goes through `headroom_compress` or `grep`/`tail`, never raw.
5. Treat an empty tool result as "check with Grep", never as "no callers".

## Files
- `SKILL.md`: the flow (the orchestrator, planner and scribe load it).
- `references/tools.md`: when, where and how to use each tool, the measured costs and the traps.
- `references/templates.md`: sub-task, briefs, reports, fix plan, ADR, hand-off.
- `scripts/resources.py`: developer count from CPU/RAM/GPU.
- `evals/`: the three test cases (G: source copy only).
