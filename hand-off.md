# Hand-off

**Updated:** 2026-12-17 — research done (Ginesys videos, procurement, Bigcapital); BMAD back-office initiative drafted; waiting for founder answers Q1–Q15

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
1. Founder answers Q1–Q15 in docs/bmad/initiative-back-office.md §5 (unanswered → labelled demo default, recorded).
2. Epic inception for E1 (product hierarchy + named attributes): research per module (memory rule), lean-planner writes stories
   with AC + verify, then build under R2 (Sonnet devs, Opus test writer, Haiku runner), publish, founder approval, retrospective.
3. Thread order: A (E1 → E8 → E11 + E16 → E17 + E18 → E19 → E25), then B, C; D only after Q1–Q3.
4. Method: BMAD (ADR-065) — artifacts in docs/bmad/; Fable session for big design calls; YAGNI. After these modules: the AI CRM,
   worked on collaboratively with the founder (he will share the app).
5. Follow-ups in todo "Phase 0 — Follow-ups".
Research sources: docs/benchmark/census/ginesys/ (video notes with transcript alignment, research-procurement.md, gap-matrix.md),
docs/benchmark/census/bigcapital/, docs/bmad/ux-flows.md. Video frames/transcripts (not in repo) are in the session scratchpad
`ginesys/` (cropped frames a_*, b_*, a2/*, tx/b_audio.srt). Founder's verdict on Ginesys: "has most of the things required, but looks
very old, like a legacy application".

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
