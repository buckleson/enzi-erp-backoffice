# Hand-off

**Updated:** 2026-12-18 — E11 Suggested buys built (8 stories), published gh-pages 9c108fc (main e5359f5); waiting for founder approval. E1 and E8 approved.

## State
- Approved: Buying, Stock, Warehouse, Selling, wave G, Phase 5 Production and Quality, Phase 6 Finance, E1 product hierarchy, E8 editable chart + store P&L.
- Demo: https://vjk7989.github.io/enzi-erp-backoffice/
- **E11 Suggested buys** (ADR-069 + addendum 1):
  - Buying > Suggested buys: one computed list per material x place, a source per line ("Below reorder level" or "Orders waiting"), a sentence saying why.
  - Ticking lines and "Create POs" makes draft POs, one per supplier x place. Changed qty or supplier needs a reason, which goes into the PO notes.
  - Buying > Suggested buys > Reorder levels: add / edit / remove min-max per material at a warehouse, each logged.
  - `@enzi/ui` has Checkbox and opt-in DataTable row selection (no select-all); Replenishment uses it.
  - Seed: 8 levels at Bhiwandi give 5 lines; no order-shortage line in the seed (D7 ruling).
- Last gate (2026-12-18, main e5359f5): domain 9,104 · ui 451 · web 11,974 (6 chunks + config) · lint · typecheck · e2e 176/176 · pages 2/2.
- ENZI-ERP-V1 review 3 (docs/benchmark/census/enzi-erp-v1-review-3.md): the delta since Dec 17 is docs only; four older ideas logged as follow-ups.

## In flight
- Nothing building.
- Codex: the user asked that Codex not start with Claude. Its Windows service (CodexSandboxService.OpenAI.Codex) is now Manual; the ChatGPT Chrome extension (profiles 1, 10, 44) still starts its browser helper — the user switches that off in Chrome.
- Old worktree folders G:\enzi-erp-backoffice.<branch> from earlier phases are still on disk (merged; wt did not remove them). Leftover G:\enzi-erp-backoffice.ci-tz is the user's to delete.
- Bigcapital clone at G:\bigcapital-ref; Kiri WSL disk repair is the user's job.

## Next step
1. Founder reviews E11 on the demo, signed in as Sourcing (Aditi): Buying > Suggested buys (5 lines; change a Buy qty, which asks for a reason;
   tick lines across suppliers, Create POs, open the draft PO); Reorder levels (raise a min, a new line appears); as a designer the list is view-only.
   Questions for the founder: should approved requisitions appear in the list (D8)? Are 21 days lead time and 5 % tax / tolerance right (D2, D3)?
   On approval: record approval + retrospective in the ADR log, mark E11 [x], board to the next epic.
2. Thread A continues: E16 stage list + multi-level BOM → E17 + E18 → E19 (adds WIP system account to STARTER_CHART) → E25. Inception first, research per module.
3. todo.md live board — update on every agent start/finish.
4. E29 storefront is last.
5. Follow-ups (todo "Phase 0 — Follow-ups"): lead time + MOQ on price-list rows; supplier scorecard; late PO alert; PO detail page shows no notes;
   "0x10" number check; dialogs opened by state lose focus on close (E8 chart page); E8 R5 wording.
E11 lessons: seed ACs must be checked against the real seed before the build (the order-shortage line could not exist); give each test-runner command
its own log and forbid a second copy (one run wrote overlapping logs); a session restart kills background runs — check logs and resume, don't trust a stopped run.
GitHub CLI: active account must be vjk7989 (`gh auth switch -u vjk7989`); the other logged-in account was active this session.

## Resources
cpu 16 logical | ram 15.4 GB | GTX 1650 4 GB | developers 3 | heavy jobs at once 1

## Tools
present: git, gh (vjk7989), node 22.18, pnpm 9.15.9, wt 0.67.0, trail, graphify, headroom, agent-reach, agent-desktop, cargo
missing: graft (fallback: trail), firecrawl (fallback: `npx -y firecrawl-cli@latest`, keyless), winget unavailable

## Gotchas
- `wt` lives in `G:/cargo/bin`: `export PATH="/g/cargo/bin:$PATH"` in Git Bash. Worktrunk pinned 0.67.0 (rustc 1.95).
- `wt merge` commits untracked files: delete apps/web/.vitest and packages/domain/.vitest first. wt removes the worktree in the background after a merge — don't reuse its folder in the next command.
- Memory is tight: one heavy job at a time; vitest `--maxWorkers=1` under `nice -n 19`; split the web suite into chunks (selling · money/attention/search/reports · buying/stock · warehouse/making · data/shell/app · approvals/handheld/settings).
- The app clock in tests: today = 2026-12-15; clock-dependent tests can change behaviour as the date moves (S6.20 bug).
- `pnpm e2e -- <files>` passes a literal "--" and runs the whole suite; use `pnpm e2e <files>`. `pnpm e2e:pages` leaves a Pages export in `.next`; run `pnpm build` before a plain e2e run.
- Pages publish: `cd apps/web && pnpm build:pages && pnpm e2e:pages`, then copy `out/` into a detached worktree of origin/gh-pages (scratchpad), add `.nojekyll`, commit, `git push origin HEAD:gh-pages`, remove the worktree.
- Static export needs ≥1 param from any `generateStaticParams`; the catch-all placeholder route was deleted in S6.25 (every menu item has a page). Adding an unbuilt menu item now needs its own page.
- Seed changes ripple into many edge tests (counts, "empty everything" setups); edge setups that empty attention sources must also empty "money-settlements" and "stock-movements".
- Don't bump a store `version` for seed changes: edge tests hard-code `enzi:v1:<store>` keys.
- Worktrees without node_modules: `pnpm install --frozen-lockfile --prefer-offline`.
- Python edits on Windows can write Latin-1 bytes; check new non-ASCII text.
- Developers must not edit *.edge.test.*; spec changes go back to the test writer.
- CI invariants: `python scripts/check_ci_workflow.py` must pass after any approved CI change. `--affected` skips tests on docs-only commits, so a green docs run says nothing about code.

## Commands
- gate (local, low RAM): `nice -n 19 pnpm turbo run lint typecheck test build --force --concurrency=1` · dev: preview "web" from .claude/launch.json — never while a gate runs
- worktree: `wt switch --create <branch> --base main --no-cd --no-hooks --format json`
- merge (from the worktree): `wt merge main --yes --no-hooks --no-squash`, then `git push origin main`
- e2e: `cd apps/web && pnpm build && nice -n 19 pnpm e2e --workers=1`
