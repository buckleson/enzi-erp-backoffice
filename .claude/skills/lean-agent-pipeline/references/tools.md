# Tools: when, where, how

The project's wrapper scripts win over the raw commands (in HyperOx, for example: `tools/cbm.sh`, `tools/graft.sh`, `tools/graphify.sh`, `tools/low.sh`). The wrappers already contain the safe flags and paths.

## 0. Presence check (orchestrator, once per session)
```bash
command -v trail graft graphify headroom wt git-wt git 2>/dev/null
ls tools/*.sh 2>/dev/null          # project wrappers
```
If a tool is missing, write "missing: X, fallback: Y" in the hand-off and use the fallback. **Never install, upgrade or run `init` for a tool without the user's OK.** Some of these commands write global hooks or config (`trail init`, `graphify install`, `headroom init/wrap/install`, `wt config shell install`).

## 1. The discovery ladder (every agent that reads code)
Go down only when the rung above has not answered the question:

| Rung | Question type | Command |
|---|---|---|
| 1 Code graph (cbm MCP / `tools/cbm.sh`) | "where is symbol X", call chains, exact snippet | `search_graph`, `trace_path`, `get_code_snippet` |
| 2 graft / Trail-Code | "where is <concept> handled", API of a file, blast radius | `ask`, `skeleton`, `callers -d 2`, `blast` |
| 3 graphify | architecture, "what connects A to B", unfamiliar module | `query`, `path`, `explain`, `GRAPH_REPORT.md` |
| 4 headroom sg (ast-grep) | structural pattern: all `match` arms, all calls of a shape | `headroom sg -l <lang> -p '<pattern>' <dir>` |
| 5 Grep / Glob | string literals, env keys, config values | Grep tool |
| 6 Read | only the lines named by rungs 1–5 | Read with offset/limit |

The graphs can lag behind uncommitted edits. Confirm the exact lines with Grep before you edit them.

**Files the graph does not index** (JS/TS mods such as `defaults/**/*.js` in h0x-ade-app, YAML, TOML, Markdown): start at Grep. **When the brief names exact lines:** go straight to those lines. In both cases, say so in the tool line (`graph skipped: …`).

**Cheapest path (measured 2026-11-10 on h0x-ade-core, 5 variants, same accuracy):** one code-graph query (`search_graph`/`trace_path`), then Grep on the named symbol, then Read only the found lines. It used the fewest tokens (72k vs 76–92k) and was the fastest. Use graft or graphify when the graph does not answer, not in addition to it.

**Known traps (measured):**
- An empty result from a tool is not proof. Confirm it with Grep before you report "no callers".
- `graft callers <name>` drops all cross-file callers when several functions share the name (it says "4 definitions share the name"). Then use `trail grep "<name>"` or Grep, and keep only the hits that resolve to the right module.
- `headroom sg` on Windows returns nothing for `$$$` patterns (for example `f($$$)`). Use single metavariables (`f($A, $B)`) or a plain identifier pattern.
- **A stale graph gives wrong answers, not just old line numbers.** On h0x-ade-app, a 7-day-old graphify graph showed callers that had moved, at the wrong lines. Check freshness before use (`detect_changes` for the code graph; for graphify, the graph date against `git log -1 --format=%cd`). Refresh after merges. `graphify update . --force` with `GRAPHIFY_BACKEND=none` took 2 min 46 s on 500k lines (local, no LLM, run at low priority as the one heavy job).
- **graphify `query` is too broad on a big repo.** It returned a cut-off list of generic nodes (57 of 975) and answered nothing in 3 of 3 runs. Use `graphify explain "<symbol>"` (all callers with file:line, test functions included) or `graphify path "A" "B"` instead.
- `graft callers <symbol>` gave the complete caller list with enclosing functions when the name was unique. It still lists test callers, so check for `#[cfg(test)]` and test modules yourself.

**Measured on a 500k-line repo (h0x-ade-app, 6 runs, all 10/10):** code graph + Grep used 21k tokens in 24 s. graphify + headroom + graft used 23k, graphify alone 26k, graphify + headroom 27k. headroom was never needed for a lookup. It pays off when output is long (logs, big diffs), not for finding code.

## 2. graft / Trail-Code (code map, no LLM, no key)
- **When:** the first step of every new sub-task (`ask`); before you change a signature (`callers`); before you open a large file (`skeleton`); before a commit or PR (`check`, `blast`).
- **Commands** (`trail …` in new installs; `graft …` or the wrapper in older ones):
  - `trail ask "<task in words>"`: ranked `file:line` hits plus learnings.
  - `trail skeleton <file>`: signatures only, no bodies.
  - `trail callers <symbol> -d 2`: who calls it, two levels deep.
  - `trail blast --base <main>`: what a diff can break. The test writer uses it to pick cases.
  - `trail check`: the diff against the repo's learnings. The orchestrator runs it before each commit; exit 1 = conflict → stop and read. It leaves an untracked `graft/` folder in the working tree: stage files by name, never `git add -A`.
  - `trail build`: rebuild the map after a batch of merges.
- **Do not:** `init` (writes global hooks), `--deep` (sends code to an LLM), `note` (only when the user asks to save a learning).

## 3. graphify (knowledge graph)
- **When:** architecture or cross-module questions; onboarding on an unfamiliar repo (read `graphify-out/GRAPH_REPORT.md` first); "how does A reach B" before you design a sub-task. The planner and the explorer use it most. Developers use it rarely.
- **Commands:** `graphify query "<question>" --budget 2000`, `graphify path "A" "B"`, `graphify explain "X"`. Exit code 3 = ambiguous name, 4 = no node. Then use rung 4/5.
- **Refresh:** `graphify update .` after merges. Code-only builds are local and free. Set `GRAPHIFY_BACKEND=none` so that docs or PDFs do not cost LLM tokens unless the user wants that.
- **Do not:** `graphify install`, `hook install`, or `watch` without the user's OK.

## 4. headroom (output compression and structural tools)
- **MCP `headroom_compress`:** use it for any tool output, log or diff over ~100 lines before you reason over it or put it in a report. **`headroom_retrieve`** gives the original back when the compressed text lacks a detail. **`headroom_stats`** shows the savings for the hand-off.
- **CLI helpers:** `headroom sg` (ast-grep: structural search/replace, rung 4), `headroom loc` (repo shape: first look at an unfamiliar repo, used by the planner), `headroom diff` (structural diff: the test writer and the reviewer read it instead of a noisy line diff).
- **`headroom wrap claude` / `proxy`:** these compress a whole CLI session. It is the user's choice. Agents do not start them.
- The Haiku runner must never paste raw logs. Use the summary template, `headroom_compress`, or `grep -n`/`tail -n`.

## 5. Worktrunk (`wt`, git-wt on Windows winget): one worktree per parallel writer
- **When:** two or more developers write in the same repo at the same time, or a risky sub-task should not dirty the main tree. Not for docs-only work or for a single developer.
- **Who:** only the orchestrator creates, merges and removes worktrees. Developers work inside the absolute path from their brief.
- **Commands** (confirmed on wt 0.67.0, 2026-11-10; check `wt <cmd> --help` once per session because flags change between versions):
  - create, non-interactive: `wt switch --create <task-branch> --no-cd --no-hooks --format json`. It prints `{"path": "..."}`, and that path goes into the brief. The worktree lands next to the repo as `<repo>.<branch>`. It took about 0.5 s and only the checkout size on disk (22 MB for core).
  - status: `wt list` (ahead/behind and dirty state of every worktree).
  - merge after green: commit in the worktree, then run `wt merge main --yes --no-hooks` from inside it. It squashes, rebases onto main, fast-forwards and removes the worktree and branch, in about 3 s. Merge one branch at a time; the next one rebases onto the new main by itself.
  - remove without merging: `wt remove <task-branch>`.
  - location: worktrees land beside the repo (`<repo>.<branch>`). If the project keeps worktrees in a cache folder, ask the user before you run `wt config create` (it writes config); otherwise accept the sibling folders and remove them when the PR is merged or closed.
  - If `wt list` warns "Configured default branch master does not exist locally", the repo uses another name (for example `main`). Pass `--base main` on create and `main` on merge. Do not change wt's config without the user's OK.
  - Without shell integration, wt cannot `cd` and prints a warning. Ignore it: agents use absolute paths. Do not run `wt config shell install` (it edits the user's shell profile).
- **Measured (2026-11-10, two developers in parallel on core):** with worktrees, each developer's `git diff` held only its own file. Each sub-task merged as one clean commit with no conflict, at the same token cost (about 16k per developer). In one shared folder, each developer's `git diff` also showed the other's edit, so commits need careful per-file staging, and a red gate cannot be pinned on one task.
- **Submodules are not copied into a new worktree or clone.** A Rust build that needs `vendor/*` then fails ("no build.zig file found"). Fill each new worktree from the local copy, with no network download: `git submodule init <path> && git config submodule.<path>.url <main-checkout>/<path> && git -c protocol.file.allow=always submodule update <path>` (7 s for the 128 MB ghostty tree). The orchestrator does this right after `wt switch --create`, before it sends the brief.
- **PATH:** the binary may live outside the default PATH (in HyperOx: `G:\cargo\bin`, added by `tools/env.sh`). Check with the project env loaded before you conclude "missing".
- **Build caches:** point all worktrees at one shared build cache (for example `CARGO_TARGET_DIR`, or the project's wrapper does it). Otherwise every worktree compiles from zero.
- **Make sure tests run the worktree's code.** An editable install (`pip install -e`), a linked `node_modules`, or a workspace symlink can point at the main tree. Then a worktree's tests silently test the old code. Check it once per worktree (for example `python -c "import pkg; print(pkg.__file__)"`) and write the check in the brief.
- **Fallback when `wt` is missing:** `git worktree add <path> -b <task-branch>`, `git worktree list`, then merge or squash by hand, then `git worktree remove <path>`.

## 6. Who uses what (the steward's checklist)

| Role | Must use | Should use | Must not |
|---|---|---|---|
| Planner (Opus) | graph/graft `ask`, graphify `query`/report, `headroom loc` | `trail blast` for risky areas | read whole files to plan |
| Developer (Sonnet) | ladder rungs 1–2 before Read; Grep check before edit | `skeleton`, `callers -d 2`, `headroom sg` | open files >150 lines whole; install tools |
| Explorer (Sonnet) | rungs 1–3 | `headroom sg` | edit anything |
| Test writer (Opus) | the diff (`headroom diff`/`git diff`), `trail blast`/`callers` for edge cases | `skeleton` of the tested API | read the developer's reasoning |
| Test runner (Haiku) | the project's low-priority wrapper; `headroom_compress`/`tail` on logs | — | paste raw logs; fix code |
| Scribe (Sonnet) | — (docs only) | `headroom_stats` for the hand-off | edit code |
| Orchestrator | `trail check` before each commit; Worktrunk for parallel writers | `graphify update`, `trail build` after a batch | let two writers share a file |

Tool log line in every report: `tools: graph N / graft N / graphify N / headroom N / grep N / read N`.
