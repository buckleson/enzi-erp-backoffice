# 01. How we work (binding)

## 1. YAGNI: build only what the acceptance criteria need
- Every line of code must serve an acceptance criterion (AC) of the current story. Add no speculative options, flags, settings, helpers, abstractions, dependencies or "future" hooks.
- Delete any code your change makes dead.
- A new dependency needs an ADR and the founder's OK, which you ask for through the main agent. Never install tools, run an `init` or add an MCP on your own.
- Keep diffs small. A story touches at most about 5 files.
- Never weaken, skip or delete a test assertion to get green. If an existing test pins behaviour that the AC changes on purpose, that is a **spec change**: list it in the epic doc, and only the test writer edits it.

## 2. BMAD: the method, one epic at a time
BMAD runs brief → PRD → UX → architecture → epics and stories → build → retrospective. For us that means:

| Step | Who | Output |
|---|---|---|
| Clarify | track orchestrator | the epic's goal and scope, plus founder questions, written down |
| Research | Sonnet explorer | `docs/benchmark/research/<epic>-research.md` |
| Plan | Opus planner | `docs/bmad/epics/eNN-<slug>.md`: rules, stories with AC, verify commands, waves, file ownership, spec changes, founder questions |
| Build and verify | Sonnet devs, Opus test writer, Haiku runner | one commit per story, all green |
| Learn | track orchestrator | a short retrospective at the bottom of the epic doc |

We do **not** use GSD or any other method. Details are in `05-epic-workflow.md`.

## 3. Roles and models (never change a role's model)

| Role | Agent type (in `.claude/agents/`) | Model | Does |
|---|---|---|---|
| Track orchestrator | your main session | **Opus** | reads, plans, briefs, rules on findings, writes fix plans, commits, keeps the board and hand-off |
| Planner | `lean-planner` | Opus | writes the epic doc, splits stories, writes fix plans when you delegate them |
| Explorer | `lean-explorer` | Sonnet | read-only research and "where is / who calls" lookups |
| Developer (at most 2 at once per track) | `lean-developer` | **Sonnet** | one story at a time, minimal diff, and its own fixes; never commits |
| Test writer | `lean-test-writer` | **Opus** | edge-case tests for EVERY story, from the diff and the AC only (never the developer's reasoning); owns `*.edge.test.*` and spec-change edits |
| Test runner | `lean-test-runner` | **Haiku** | runs the checks, one at a time, and returns a short summary |
| UX reviewer (optional) | `lean-ux` | as in its file | screenshot review when an epic adds big screens |
| Fable (exception) | `claude` with `model: fable` | Fable | only for critical design direction, visual judgement, architecture forks, or a bug that survived a fix round |

- Never use `general-purpose` or plain `claude` agents for a role.
- The agent cards in `.claude/agents/` and the skill in `.claude/skills/lean-agent-pipeline/` come with the repo. Read `.claude/pipeline-rules.md`; it wins over the skill where they differ.

## 4. The flow per story (no step skipped)
1. The story is on your board as `[ ]`, with its AC and verify command taken from the epic doc.
2. Mark it `[.]` (building), create the developer's worktree (see 02), and send the brief using the template below.
3. The developer implements, runs verify, and reports with a tool log.
4. The **Opus test writer** writes edge tests from the diff and the AC only.
5. The **Haiku runner** runs verify, the new tests, the affected folders, lint and typecheck. Take the heavy lock if you are on the shared PC.
6. **Green:** commit on your track branch (one story = one commit, files staged by name, never `git add -A`, no attribution lines). Push the branch. Mark the story `[x] <hash>` on your board.
7. **Red:** stop related work. Write a fix plan; the same developer fixes it and Haiku re-runs. **No new story starts until it is green.** After two failed fix rounds, ask through your board's Questions section (see 04).

## 5. Brief template (orchestrator → developer)
```
Story <id>: <title>
Worktree: <absolute path>          Branch: <branch>
Goal: <one sentence>
Spec: docs/bmad/epics/<file>.md §<sections>; ADR-<n>
Files (≤5): <path:lines or "new">
AC: exactly <story> AC 1..n (copy them if short)
Verify: <exact command>
Out of scope: <what not to touch>
First tool: <what to read first>
Report: diff summary, verify result, tools: graph N / graft N / graphify N / headroom N / grep N / read N
```

## 6. Product rules that apply everywhere
- **Design system:** all UI comes from `@enzi/ui` (`packages/ui`, shadcn on Radix, Tailwind v4). Tokens live only in `packages/ui/src/styles/tokens.css`. Apps never style raw HTML when a ui component exists, and never hard-code colours or spacing. A new component goes into `packages/ui` with an export and a test.
- **Domain logic** lives in `packages/domain` as pure functions with zod schemas and tests. Screens call it.
- **Data:** localStorage repos `enzi:v1:*`. A new repo gets a new key; never reuse one. Seeds live in `apps/web/src/data/seed/`. Use no real personal names in seeds, and never commit client source documents (`sources/` is gitignored).
- **Copy:** plain English, short sentences, Indian formats (en-IN numbers, ₹, dates DD MMM YYYY).
- **Reuse of outside code:**
  - **ENZI-ERP-V1** (`Cloudspears-Nik/ENZI-ERP-V1`, private, the founder's own) may be lifted directly. Prefer its plain TypeScript logic, adapted to our zod domain. Read it with `gh` using an account that has access, or ask the main agent for an extract.
  - **Bigcapital** (`bigcapitalhq/bigcapital`, AGPL-3.0) may be ported, except its `EE` folders. Follow ADR-074: add `LICENSE` and `NOTICE.md` on first use, and start each derived file with a header naming its source path.
  - Other projects: rules and flows only, no code.
- **Safety:** no secrets, never read `.env*`, never touch browser data or passwords.

## 7. Done means
- Every AC of every story is covered by a test.
- The verify commands, lint and typecheck are green.
- The epic e2e passes.
- The epic doc is complete, with its retrospective.
- Your board says "ready for review".
- The main agent has verified and merged the work.
- The founder has approved the epic. Only after approval does the main agent mark it `[x]` in `todo.md`.
