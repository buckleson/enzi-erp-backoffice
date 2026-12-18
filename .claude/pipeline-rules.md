# User's standing work rules (authoritative; override any skill or agent text that conflicts)

Apply to every task the user assigns that involves building, changing or fixing something.
Procedure = the `lean-agent-pipeline` skill; these rules win where it differs.

1. **Opus orchestrates.** The main session (Opus) is the orchestrator. It first writes a detailed
   plan (planning may go to `lean-planner`, Opus), splits it into tasks and sub-tasks, and gives each
   worker clear, complete instructions (templates §2 brief).
2. **Sonnet does the work.** Code, edits, research and other execution go to Sonnet agents
   (`lean-developer`, `lean-explorer`; several in parallel when sub-tasks are independent).
   Never use `general-purpose`/`claude` agents for a role; never override a role's model.
   **Exception — Fable (CLAUDE.md R3.9/R3.9a, settled 2026-11-22).** Fable is not a lean-* role
   on a different model; it is its own role, and it is spawned as `claude` with `model: fable`
   only because no `lean-fable` agent type exists. Use it for critical design directions, visual
   judgements, architectural forks and bugs that survived a fix round — never for routine
   implementation, which stays Sonnet's, and never as a substitute for the Opus test writer.
3. **A separate Opus agent writes the tests.** `lean-test-writer` (Opus) writes test cases with edge
   cases for EVERY task and sub-task, from the diff + acceptance criteria only.
4. **Haiku runs the tests.** `lean-test-runner` (Haiku) runs them and sends a summarized report to Opus.
5. **Fix before moving on.** On any failure, Opus writes a fix plan, the Sonnet developer that wrote
   the code applies it, Haiku re-runs. NO new task or sub-task starts until the failure is green.
   Two failed fix rounds on one problem → ask the user.
6. **Opus keeps the three docs current itself** (at the workspace root unless CLAUDE.md names others):
   - `todo.md` — every task/sub-task, with a bracket marker at the END of the line:
     `[ ]` pending · `[.]` ongoing (incl. testing / fixing — add a short note) · `[x]` done.
     No other markers.
   - `architecture-record-document.md` — append-only ADRs for decisions.
   - `hand-off.md` — state, in flight, next step, gotchas, commands; rewritten at each phase end,
     session end, and before context runs out.
   At session start (and after a compaction) read hand-off → todo → ADR before doing anything.
7. **Tools installed:** `agent-desktop` (Windows desktop UI automation via accessibility tree; skill
   `agent-desktop`) and `agent-reach` (read-only web/social/GitHub/YouTube reading; skill `agent-reach`).
   Use them when a task needs desktop GUI control or content the built-in web tools cannot reach.
