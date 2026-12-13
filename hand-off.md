# Hand-off

**Updated:** 2026-12-13 — Phase 5 in progress (S5.1–S5.11 merged, S5.12 + S5.13 developing)

## State
- Modules done and approved on main: **Buying** (v1, v2) and **Inventory/Stock** (approved 2026-12-11). Demo: https://vjk7989.github.io/enzi-erp-backoffice/
- Phase 3 **Selling** (ADR-034 + addendum 1) on main: access + `support` role; ledger sale kinds; pricing/GST/invoice numbering; customers, points, store credit, messages; web orders (pay demo, reserve, change size, cancel); shipments (pick, ship, deliver, failed ×3, RTO); tax invoices + credit notes per GSTIN/series; till (sessions, sale, close, review) + till returns; real store sales in replenishment; Selling attention items; customer returns (web + RTO, inspect, refund to credit with credit note, exchange); global search over Selling.
- Data: browser localStorage via repository port (ADR-015); seed JSON in apps/web/src/data/seed (selling seeds in seed/selling).
- Last green gate (search, 2026-12-11): web 6,025 · domain 5,173 · ui 372 unit tests; 75 e2e; 2 pages.

## In flight
- Wave G approved 2026-12-13 (gh-pages f22fb77). Phase 5 plan in docs/plan.md "Phase 5 — Production and Quality".
- Merged on main: S5.1–S5.11, S5.7a (AQL rows fixed from ENZI-ERP-V1 table), S5.7b (inspection judgement ported), S5.21 (colour-specific BOM), domain parts of S5.15 close-out and S5.16 scorecard. Developing: S5.12 (production order detail, worktree p5-12-po-detail) and S5.13 (inspection screens, p5-13-inspections). Then S5.14 gate, S5.15/S5.16 screens, S5.17 attention, S5.18 search, S5.19 e2e, S5.20 publish.
- ENZI-ERP-V1 (user's own repo, ADR-052 + addenda): review in docs/benchmark/census/enzi-erp-v1-review.md; logic may be ported; ran locally under Kiri (Docker Desktop engine broken by stale socket files); 32 screenshots in sources/benchmark/enzi-erp-v1-screens/ (gitignored). Its Postgres+S3 containers still run under Kiri (DOCKER_HOST=npipe:////./pipe/kiri, Kiri bin at %LOCALAPPDATA%\Kiri\bin). Clone + restart scripts in the session scratchpad.
- User decisions today: keep typing a SKU at the till; till/invoice rules unchanged (ADR-052 addendum 2).
- Production census video top-up blocked (YouTube IP block + agent-reach 429); plan relies on pages (census §5).
- Last green gate (g21-e2e): web 9,364 · domain 6,534 · ui 411 unit (4 load timeouts pass in isolation); 117 e2e; 2 pages.

## Next step
1. Run Phase 5 waves per docs/plan.md (S5.1 merges first; rebase + re-gate after each seed-changing merge). Then e2e S5.19, republish, ask for approval.
2. Then Phase 6 Finance (census/finance.md), Phase 7 HR and payroll.
3. Follow-ups in todo "Phase 0 — Follow-ups" (vitest timeout under load; dispatchTransfer raw SKU id; Orders-not-shipped tile range).
Known follow-ups: template approval still uses its own approveTemplate(); edge tests hard-code `enzi:vN:` storage keys; fabric/trim stock not in the ledger.
Gotchas: subagents that leave background jobs can't send a final report — check their worktree directly; stop them with TaskStop before gating.
Full web suite under load can time out a few Buying tests or hit "Failed to start forks worker" — re-run the files in isolation, then the suite.
Local-date guard (`buying/integration.edge.test.ts`) forbids `toISOString().slice(0,10)` anywhere in src/app — use localToday/localDate or Date.UTC parts.
Merging a seed change breaks other branches' count-based tests — rebase and re-gate the rest after each merge.

## Resources
cpu 16 logical | ram 15.4 GB | GTX 1650 4 GB | developers 3 | heavy jobs at once 1

## Tools
present: git, gh (vjk7989), node 22.18, pnpm 9.15.9, wt 0.67.0, trail, graphify, headroom, agent-reach, agent-desktop, cargo
missing: graft (fallback: trail), firecrawl (fallback: `npx -y firecrawl-cli@latest`, keyless), winget unavailable

## Gotchas
- Worktrunk latest needs rustc 1.99; local rustc 1.95 → pinned `worktrunk 0.67.0`.
- `wt` lives in `G:/cargo/bin` (not on PATH by default): `export PATH="/g/cargo/bin:$PATH"` in Git Bash.
- No low-priority wrapper in repo; Haiku runner uses `nice -n 19`.
- CI invariants: `python scripts/check_ci_workflow.py` must pass after any approved CI change.
- e2e: `cd apps/web && pnpm e2e` (builds + starts on :3100; workers 1; seed reset once per tab)
- Memory: run only ONE heavy job (full gate/e2e/build) at a time; devs verify with targeted vitest + lint + typecheck only.
- Developers must not edit *.edge.test.*; spec changes go back to the test writer.
- Old merged worktree folders (p1-ui, p1-data, p1-shell, s0-foundation…) were not removed by wt on Windows; clean with `git worktree prune` after checking `git worktree list`.
- Merge CI-affecting branches after the lockfile exists on main (pnpm/action-setup reads `packageManager`).
- `@enzi/ui` is source-only; apps consume it via `transpilePackages`.

## Commands
- gate (local, low RAM): `nice -n 19 pnpm turbo run lint typecheck test build --force --concurrency=1` (ADR-026) · dev: preview "web" from .claude/launch.json — never while a gate runs
- worktree: `wt switch --create <branch> --base main --no-cd --no-hooks --format json`
- merge (from the worktree): `wt merge main --yes --no-hooks --no-squash`, then `git push origin main`
