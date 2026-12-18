# Templates

## 1. Sub-task (the planner writes it; the scribe puts it in the todo before work starts)
```
- <ID> · <repo/area> · <goal in one line> [ ]
  files: <≤5 paths>          size: S|M|L      dev: D1..D5
  AC: <observable acceptance criteria, one per line>
  verify: <exact command(s)>
  deps: <ids or none>        tools: <e.g. graft ask + callers; headroom sg>
  worktree: <path or main>
```
Docs-only sub-tasks also need a command for `verify`, for example `grep -c "<each new key or flag>" docs/config.md` (every new name appears), plus a link check if the repo has one. "Manual check" is not a verify command.
States (marker at the END of the line, user rule): `[ ]` pending · `[.]` ongoing (add a note: testing / fixing / blocked by <id>) · `[x]` done (commit hash when there is one). No other markers.

## 2. Briefs (the rules live in the agent files; a brief carries only the task)
Start every brief with one header line: `Agent: lean-<role> (<model>) · Task <ID>`, for example `Agent: lean-test-runner (Haiku) · Task S1`. Then the reader, the steward and the user can see the model for each role at a glance.
**Planner:** "Goal: <…>. Docs: <todo/ADR/hand-off paths>. Developers: <N from resources.py>. Constraints: <gate, safety, ruled out>. Return sub-tasks (template §1), the assignment with points per developer, and ADR candidates."
**Developer:** "Task <ID> · <repo>. Work dir: <absolute path or worktree>. Files: <list>. AC: <…>. Verify: <cmd>. Tools to start with: <…>. Ruled out: <…>. Other agents are editing: <files>."
**Test writer:** "Task <ID> · <repo>. Diff: `git diff -- <files>` in <dir>. AC: <…>. Test style: <existing test file>. Check that the test harness exercises the API's real contract (for example a stub must honour an `expected`/CAS argument), or the tests prove nothing." The orchestrator keeps its own suspicions OUT of this brief. In the pilot, the test writer found the real bug on its own.
**Test runner:** "Task <ID> · <repo>. Dir: <path>. Commands in order, one at a time: <verify>; <new tests>; <gate>. Full logs to: <reports dir>/<ID>.md. Return only: GREEN/RED, a table of command/result/time, and for each failure: test name, file:line, ≤15 error lines, one-line probable cause, exact repro command."
**Explorer:** "Question: <…>. Repo: <…>. A useful answer is: <file:line list / call chain / yes-no>."
**Fix (to the original developer via SendMessage):** "Fix for <ID>. Run `git diff --stat` first. Plan: <fix plan §5>. Verify: <cmd>. Report as before."

## 3. Developer report
```
<ID> done | blocked
files: <path (+a/-b)>
verify: <command> → <pass/fail + ≤5 lines>
YAGNI exceptions: <none | what + why>
risks for other tasks: <none | …>
tools: graph N / graft N / graphify N / headroom N / grep N / read N
```

## 4. Test-runner summary (Haiku → Opus). Return ONLY this; the full log stays in the file.
```
<ID> RESULT: GREEN | RED
| command | result | time |
failures:
- <test name> — <file:line>
  error (≤15 lines): …
  probable cause (1 line): …
  repro: <exact command>
new tests: <n pass / n fail>   baseline-known failures ignored: <list or none>
full log: <path>
```

## 5. Fix plan (Opus)
```
FIX <ID>-f<n>
root cause: <one or two sentences, with file:line>
change: <what to change in which file; smallest change that fixes the cause>
do not: <weaken tests / unrelated refactor / …>
proof: <the failing test that must pass + verify command>
blocked tasks to release when green: <ids>
```

## 6. ADR entry (append-only)
```
## ADR-<n>: <title>  (<date>, status: accepted | superseded by ADR-<m>)
Context: …
Decision: …
Consequences: …
```

## 7. Hand-off (overwrite each time)
```
# Hand-off <date time>
State: <phase, last green commit>
In flight: <ID → developer → state>
Blocked: <ID → reason>
Next step: <one concrete action>
Resources: <resources.py line>   Developers: <N>
Tools: <present / missing + fallback / confirmed wt forms>
Steward: <misses per role this session>
Gotchas: …
Commands: …
```
