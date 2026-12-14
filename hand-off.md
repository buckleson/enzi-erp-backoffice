# Hand-off

**Updated:** 2026-12-14 — Phase 5 Production and Quality published (gh-pages f4421d9); awaiting user approval

## State
- Approved modules: Buying, Stock, Warehouse, Selling, wave G gap closure (approved 2026-12-13).
- **Phase 5 Production and Quality ("Making") built and published**: gh-pages f4421d9 (main 523a63a). Awaiting user approval. Demo: https://vjk7989.github.io/enzi-erp-backoffice/
  - Tech packs (versions, POM grading/tolerance, BOM incl. colour-specific lines, designer → founder approval), cost sheet per colour; sample stage + PP bulk gate; production orders (size ratio, fabric by, T&A, stage reports, late reasons, notify sourcing lead, materials at factory, close-out with ledger consumption); fabric/trim in the ledger with issue to factory; inspections (AQL 4.0 GII from ISO 2859-1 Table II-A, defects + photos, POM measurements required, suggested result + what is missing — ported from ENZI-ERP-V1, rework re-inspection by QC only); final-inspection gate on job-work receipts (desktop + handheld); factory scorecard + weekly report lines; Making attention items; global search.
  - ADR-044..052 (+ ADR-049 addendum 1, ADR-052 addenda 1–2).
- Last gate (main, before e2e specs): web 10,336 · domain 7,562 · ui 411 unit; lint/typecheck/build green; e2e 115/117 (2 specs updated in S5.19); pages 2/2. S5.19 run: 36/36 (18 new Making e2e + roles + work-orders + others).

## In flight
- Nothing building. Awaiting the user's approval of Phase 5.
- ENZI-ERP-V1 (user's own repo): its Postgres + S3 containers still run under Kiri (DOCKER_HOST=npipe:////./pipe/kiri; Kiri at %LOCALAPPDATA%\Kiri; engine started with `kiri-win.exe --background --distro kiri`). Clone, env.sh, shots.cjs, routes.json in the session scratchpad. 32 screenshots in sources/benchmark/enzi-erp-v1-screens/.

## Next step
1. On approval: record it (ADR log + todo S5.20 [x]); plan Phase 6 Finance from docs/benchmark/census/finance.md + ENZI-ERP-V1 E1 rules (docs/benchmark/census/enzi-erp-v1-review.md) and its finance screens/screenshots.
2. Then Phase 7 HR and payroll (ENZI-ERP-V1 E2 rules).
3. Follow-ups in todo "Phase 0 — Follow-ups" (PO-IN-000224 status quirk; vitest timeout under load; dispatchTransfer raw SKU id; Orders-not-shipped tile range).
Gotchas added this phase:
- `wt merge` commits untracked files: delete apps/web/.vitest and packages/domain/.vitest before merging (now gitignored).
- Don't bump a store `version` for seed changes: edge tests hard-code `enzi:v1:<store>` keys; returning visitors use "Reset demo data".
- `pnpm e2e -- <files>` passes a literal "--"; use `pnpm e2e <files>`. `pnpm e2e:pages` leaves a Pages export in `.next`; run `pnpm build` before a plain e2e run.
- Worktrees without node_modules: run `pnpm install --frozen-lockfile --prefer-offline`; never leave junctions (remove with `cmd //c rmdir`).
- Python edits on Windows can write Latin-1 bytes (the search "·" bug); check new non-ASCII text.
- Docker Desktop's engine is broken by stale socket files in %LOCALAPPDATA%\Docker\run; use Kiri.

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
