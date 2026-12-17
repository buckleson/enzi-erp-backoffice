# Hand-off

**Updated:** 2026-12-17 — E8 Editable chart of accounts + store P&L built (9 stories), published gh-pages 51ac41e (main 7a55fc7); waiting for founder approval. E1 approved.

## State
- Approved modules: Buying, Stock, Warehouse, Selling, wave G gap closure, Phase 5 Production and Quality (approved 2026-12-14).
- **Phase 6 Finance built and published**: gh-pages 3659ab5 (main d5092e6). Awaiting user approval. Demo: https://vjk7989.github.io/enzi-erp-backoffice/
  - Two books (ENZI Singapore SGD, ENZI India INR), frozen starter chart, integer minor units, FY Apr–Mar (period ids are fiscal months: Dec 2026 = co-xx-2026-09), go-live 2026-11-01 (earlier events are opening history, not posted).
  - Posting runner (idempotent by source key) for buying, stock, selling, store money, payments, landed cost, intercompany; exceptions list; manual journals + reversal; trial balance, P&L, balance sheet, monthly P&L pack in the outbox.
  - Period close with blockers (pending events, drafts, exceptions, unconfirmed placeholder settings); founder-only reopen with reason.
  - Payables and payment runs: Singapore pays all suppliers (ADR-058 addendum 1); maker ≠ approver; bank CSV once; mark paid with FX gain/loss; unverified bank refused.
  - Landed cost to stock value; intercompany customs transfer at SG average cost × (1 + markup) with adviser confirm of the markup and of import IGST recoverable (both placeholders until confirmed).
  - Store money: till close → deposit; card settlement import with unmatched rows on Needs attention; store-credit and points liabilities vs the ledger; accountant export CSVs; 8-year retention notice.
  - Money attention items + search (JE-, PMT-, LC- numbers). ADR-053..061 (+ addenda), ADR-064 (+ addendum 1).
- Last gate (S6.24 branch, 2026-12-15): domain 8,621 · web 11,433 unit (1 stale test then fixed) · lint/typecheck green · e2e 149/149 · pages 2/2. CI on GitHub green on 661af32 (web 11,476).
- CI had been red on every code commit since Phase 5 (UTC runner vs tests that assume India time) — fixed by ADR-064 (vitest TZ Asia/Kolkata) and a 15 s test time limit.

## In flight
- Nothing building. Phase 6 approved 2026-12-15.
- Bigcapital clone at G:\\bigcapital-ref (not in our repo; .env with local-only secrets; docker-compose.local.yml override). Running it is blocked: Kiri's WSL disk is read-only (emergency_ro) — repair needs `wsl --shutdown` + e2fsck (left to the user); Kiri has only 3.8 GB RAM. The repo's screenshots/ folder has 12 official screens.
- Leftover folder G:\enzi-erp-backoffice.ci-tz (half-removed worktree) — the safety check blocked my delete; the user was asked to remove it.
- ENZI-ERP-V1 (user's own repo): Postgres + S3 containers run under Kiri (DOCKER_HOST=npipe:////./pipe/kiri). Screenshots in sources/benchmark/enzi-erp-v1-screens/.

## Next step
1. Founder reviews E8 on https://vjk7989.github.io/enzi-erp-backoffice/ (sign in as Finance):
   Money › Books › "Chart of accounts" (add / edit / retire / bring back; System pills; headings 6300, 6400);
   Money › Journals › Post pending, then a manual journal on 6310 Store rent with a store per line;
   trial balance (heading subtotals); Money › Reports › "Store P&L" (store columns, Not by store, Company total, period, CSV).
   Journals are not seeded: the Store P&L is empty until "Post pending" runs. On approval: record approval + retrospective in the
   ADR log, mark E8 [x], board to the next epic.
2. Thread A continues: E11 suggested buys (ENZI-ERP-V1 C3 replenishment formula, docs/benchmark/census/enzi-erp-v1-review-2.md)
   → E16 stage list + multi-level BOM → E17 + E18 → E19 (adds WIP system account to STARTER_CHART; list the 37-account tests) → E25.
   Inception first (lean-planner), research per module, then build under R2.
3. todo.md live board — update on every agent start/finish (ADR-065 addendum 1).
4. E29 storefront is the last epic; ENZI-ERP-V1 D2 rules + tokens noted in review-2 (check tokens against sources/pdf/enzi-intro.md).
5. Follow-ups (todo "Phase 0 — Follow-ups"): "0x10" number check; dialogs opened by state lose focus on close (no DialogTrigger,
   e.g. money/chart/chart-page.tsx:96) — app-wide a11y fix; epic R5 wording ("bring back always allowed") vs the heading rule.
E8 lessons: stories that depend on another story's web wiring (E8.8 on E8.4) must wait for its merge, or tests go red for the wrong
reason; spec-change lists missed 3 old tests (book detail 37→45, finance "Edit chart", inactive-not-retired store fixture) — rule them
like E1 (exempt only the new permitted action); ask the test writer for a currency-bearing money format check on every new sentence.
GitHub CLI: active account must be vjk7989 (`gh auth switch -u vjk7989`).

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
