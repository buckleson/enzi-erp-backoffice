---
name: lean-agent-pipeline
description: Multi-agent build pipeline with fixed model roles (Opus plans, writes edge-case tests and fix plans; Sonnet scribe keeps todo/ADR/hand-off and audits tool use; 3-5 Sonnet developers sized to CPU/RAM/GPU; Haiku runs tests and summarizes), strict YAGNI coding, and token-saving tools (code graph, graft/Trail-Code, graphify, headroom, Worktrunk worktrees). Use this whenever a coding task is big enough to split across agents, when the user says "orchestrate", "run the pipeline", "spawn developers", "plan tasks and subtasks", "write the ADR / hand-off / todo", "fix plan", or asks agents to use graft, graphify, headroom or worktrunk, even if they do not name this skill.
---

# Lean agent pipeline

> **User rules override this skill:** read `.claude/pipeline-rules.md` (in this repo; `~/.claude/pipeline-rules.md` on the founder PC) first. In short: the Opus orchestrator writes todo/ADR/hand-off itself; todo markers are only `[ ]` pending · `[.]` ongoing · `[x]` done, at the END of each line; on any red, fix it first and start no new task until green.

This skill is the procedure. The roles live in `.claude/agents/lean-*.md`, so a brief carries only the task. The project's own `CLAUDE.md` / `AGENTS.md` wins for project facts (paths, gates, safety). This skill wins for the flow.

Read `references/tools.md` before you brief the first agent. It says which tool to use, when and where. Use `references/templates.md` for every sub-task, brief, report and doc entry.

## Why it is built this way

- **Each model does what it is best value for.** Opus thinks: it splits work, finds edge cases, and decides fixes. Sonnet writes code and keeps docs. Haiku runs commands and condenses long output. A wrong model costs either quality (Haiku planning) or money (Opus running `cargo test`).
- **Tokens are the budget.** Graph queries return 20 lines where a file read returns 2,000. Every agent looks at the map before it opens files.
- **YAGNI keeps diffs small.** Small diffs are cheaper to test, review and revert.
- **A failure stops only what it touches.** Unrelated work keeps going, so one bug does not idle four developers.

## 1. Roles and models (pinned in the agent files; never override in a brief)

| Role | Agent | Model | Owns |
|---|---|---|---|
| Orchestrator | main session, or `claude --agent lean-orchestrator` | Opus | the flow, decisions, halts, merges, commits |
| Planner | `lean-planner` | Opus | task → sub-task split, balance across developers, fix plans |
| Docs | the orchestrator itself | Opus | todo, ADR, hand-off (user rule) |
| Tool steward (optional) | `lean-scribe` | Sonnet | audits report tool logs only; never edits the docs |
| Developer ×3–5 | `lean-developer` | Sonnet | one sub-task at a time, minimal diff, and its own fixes |
| Explorer | `lean-explorer` | Sonnet | read-only "where / who calls" answers before a brief |
| Test writer | `lean-test-writer` | Opus | edge-case tests from the diff and AC only |
| Test runner | `lean-test-runner` | Haiku | runs tests and gate, writes the summarized report |

Subagents cannot start other subagents. So the orchestrator must be the main thread. Either the user starts `claude --agent lean-orchestrator`, or the main session loads this skill and acts as the orchestrator. If the main session is not Opus, send every planning and fix-planning step to `lean-planner`, so that the thinking still runs on Opus.

## 2. Session start

1. Read the project's hand-off, then the todo, then the ADR file. If CLAUDE.md names these files, use those names. Otherwise use `hand-off.md`, `todo.md` and `architecture-record-document.md` at the workspace root.
2. Run `python <this skill>/scripts/resources.py`. It prints CPU, RAM, GPU and the developer count (3–5). Record the line in the hand-off.
3. Check which tools are present (`references/tools.md` §0). Never install a missing tool without the user's OK. Write "missing: <tool>, fallback: <x>" in the hand-off and use the fallback.
4. Check that the graphs are fresh, and refresh stale ones (tools.md §1).

## 3. Flow

### 3.1 Plan (Opus)
The orchestrator sends the goal to `lean-planner`, with the paths of the relevant docs and the developer count. The planner returns:
- tasks → sub-tasks in the template (`templates.md` §1): ≤ ~5 files each, one AC set, an exact verify command, deps, size S/M/L, and the tools to use;
- a balanced assignment (below);
- the ADR candidates (decisions that are not obvious from the code).

**Map once, hand down lines.** The planner (with the graph, graft and graphify) finds the exact `file:line` ranges, and every sub-task carries them. Then developers skip discovery: in the pilot, a developer with exact lines used 17k tokens and finished in 16 s. Fact-finding budget: the planner spends at most ~40k tokens on lookups. For "where is / who calls" questions it lists them, and the orchestrator sends them in parallel to `lean-explorer` (Sonnet, ~20k each). Research that shapes a decision (CI logs, cache limits) stays with the planner.

Then the orchestrator writes every sub-task into the todo with `[ ]` and appends the ADRs. **No developer starts before its sub-task is in the todo.**

### 3.2 Developer count and balance
- Take the count from `resources.py`. Cap it by the number of sub-tasks that can run in parallel now. Five developers with two parallel sub-tasks is waste.
- Points: S=1, M=2, L=3. Give each next sub-task to the developer with the fewest queued points.
- **Hard rule:** sub-tasks that share a file go to the **same** developer, in order. Then no two writers touch one file, and the developer already has the context.
- **Soft rule:** a sub-task that only depends on another one (it uses its API but edits other files) should go to the same developer too. It may go to another developer when that keeps the balance, if it starts only after its dependency is green. Write the reason in the plan.
- Before the scribe writes the plan, the orchestrator checks it: no file in two developers' queues, and no dependency without an order.
- Every developer gets a queue of at least two sub-tasks when the work allows it, so nobody waits idle. A difference of one or two points between developers is fine.
- Only one heavy job (build, full test suite) runs at a time across all agents. API-bound coding runs in parallel. Local builds do not.

### 3.3 Isolation (Worktrunk)
When two or more developers write in one repo at the same time, give each developer its own worktree (`tools.md` §5). The orchestrator creates the worktree and fills its submodules from the local copy, then passes its absolute path in the brief. The orchestrator merges a worktree only after its sub-tasks are green, with `wt merge main --yes --no-hooks`, one branch at a time. With one developer per repo, or a docs-only task, work in the main tree. Measured: worktrees kept each diff to one task and gave clean one-commit merges. A shared folder mixed both developers' edits into every diff.

### 3.4 Build (Sonnet developers)
Brief = `templates.md` §2. The developer:
1. Finds code through the tool ladder (tools.md §1–4). It opens a file only after the map has named the lines.
2. Writes the minimal diff (§4 YAGNI).
3. Runs the sub-task's verify command.
4. Reports with the report template, ending with the tool log line `tools: graph N / graft N / graphify N / headroom N / grep N / read N`.

The orchestrator sets the todo to `[.]` at the start and keeps `[.] (testing)` at the report.

### 3.5 Edge-case tests (Opus)
`lean-test-writer` gets **only** the diff and the AC, never the developer's reasoning. Then the tests check the requirement and not the developer's belief about it. Required cases: empty/null input, boundaries, the error/rejection path, Windows paths when files are touched, concurrency/remote when relevant. Use the repo's test style and no new dependencies.

### 3.6 Run and summarize (Haiku)
`lean-test-runner` runs: the verify command, then the new tests, then the repo gate, one command at a time. It writes the full log to the reports folder and returns **only** the summary (`templates.md` §4). The summary has: pass/fail per command, each failure with test name, `file:line`, ≤15 lines of error, a one-line probable cause, and the exact command to reproduce it. Long logs go through `headroom_compress` or `grep`/`tail`, never raw.

### 3.7 Green
The orchestrator marks `[x]` (with the commit hash when there is one). The orchestrator commits one sub-task per commit, after the verify command and the gate pass. Then the developer takes the next sub-task in its queue.

**Variant: CI-gated repo, or merges need the user's OK** (common: read the project's CLAUDE.md):
1. After the local checks are green, commit in the worktree (stage files by name, never `git add -A`) and push the branch.
2. Open a DRAFT PR. CI green = the sub-task is READY (`[.] (READY, awaiting merge)` in the todo).
3. Leave the worktree. Do NOT run `wt merge`.
4. After the user's OK, merge through the PR, then `wt remove <branch>`.

### 3.8 Red: fix first (user rule)
1. **Stop** the sub-tasks that are related to the failure: same files, a dependency on the failing sub-task, or the same module/crate whose gate is red. The orchestrator marks them `[.] blocked by <id>`. No NEW task or sub-task starts until the failure is green; in-flight unrelated work may finish its current sub-task but not take the next. Nothing merges or commits in that repo until it is green again, because a red gate cannot prove anything.
2. **Fix plan (Opus).** The orchestrator, or `lean-planner` if the main session is not Opus, reads the Haiku summary and writes a fix plan (`templates.md` §5): root cause, files, the change, the test that proves it. Fix the root cause, never the test. Never weaken, skip or delete an assertion.
3. **Fix (Sonnet).** Send the plan with SendMessage to **the developer that wrote the sub-task**. It still has the context. If that agent is gone, spawn a new `lean-developer` with the fix plan, the diff and the summary.
4. Re-run 3.6. Green → unblock the related sub-tasks (drop the `blocked by` note) and only then continue to the next task.
5. Two failed fix rounds on one problem → stop that line of work and ask the user. Do not loop.

### 3.9 Docs always current (scribe)
- The todo changes the moment a state changes: `[ ]` → `[.]` → `[x]` (marker at the end of the line; notes like `(testing)` / `blocked by <id>` go before it).
- ADRs are append-only: supersede an ADR, never rewrite it.
- The scribe rewrites the hand-off at the end of each phase, at the end of the session, and when the orchestrator's context grows long. The hand-off has: state, in flight, next step, gotchas, commands, missing tools.
- The orchestrator (Opus) edits the docs itself with small line edits; no scribe round-trips needed.

## 4. YAGNI (every coding agent)
- Build only what the current sub-task's AC needs. Add no option, flag, env var, config key, helper or abstraction without a caller today.
- Edit existing code before you add files. Add no new dependency unless the task cannot be done without it. If you must add one, it needs an ADR.
- Delete the code that your change makes dead, in the same sub-task.
- Add no "future" hooks, no compat layers nobody asked for, no refactors beside the change.
- If YAGNI and the AC conflict, the AC wins. Write the exception and the reason in the report.

## 5. Tool steward (scribe)
For every developer, explorer and test-writer report, the scribe checks the tool log against `tools.md` §6:
- Code discovery started with the graph, graft or graphify, not with Read or Grep. If the log shows `graph 0 / graft 0 / graphify 0` for a code change, the tool line itself must say why: `tools: … (graph skipped: lines given)` or `(graph skipped: JS/YAML, not indexed)`. A skip with a stated reason is not a miss.
- No whole-file read over ~150 lines when a skeleton or snippet would do.
- Long output went through `headroom_compress`, `grep` or `tail`.
- Parallel writers in one repo used their worktree.
- The work ran on the right model: the orchestrator spawned the agent type from the role table (§1), and no brief overrode `model`.

A failed check goes back to the orchestrator with one line: who, what, which rule. The orchestrator sends the report back to the agent. The scribe counts the misses per role in the hand-off, so that repeated misses become an ADR or a brief change.

## 6. Model switching
Model choice is fixed by the agent file, not by mood. Planning, test design and fix design → Opus agents. Code, docs and audits → Sonnet agents. Commands and summaries → Haiku. The `model` parameter in a brief may only pick the model that the role table names. If a project memory or CLAUDE.md forbids a model, that rule wins (for example "never Fable").

## 7. Token budget
- **Always spawn the `lean-*` agent type, never a general-purpose agent, for a role.** Measured on the same real task with the same score: the `lean-developer` agent used 19.7k tokens in 23 s, while a general-purpose agent with the same card used 72k tokens in 36 s. A role agent starts with only its short card and its few tools.
- The developer, explorer, test-writer and test-runner agents carry short role cards and do not preload this skill. Only the orchestrator, planner and scribe load it. A card gave the same accuracy with about 20 % fewer tokens per run. Keep the cards short, and put new rules there only when the role needs them.
- In a brief, name the first tool to use (usually the code graph). A brief that says "use all tools" makes agents call tools that add nothing.

## 8. Files in this skill
- `references/tools.md`: when, where and how to use each tool, with fallbacks. Read it once per session.
- `references/templates.md`: sub-task, briefs, reports, fix plan, todo/ADR/hand-off entries.
- `scripts/resources.py`: resource probe → developer count.
- `HOW-TO-RUN.md`: how to start the pipeline, the flow in short, and the measured results.
