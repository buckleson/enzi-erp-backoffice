# 02. Setup, commands and machine rules

## 1. Accounts
| Who | GitHub account | Rights |
|---|---|---|
| Main agent (founder PC, track P) | `vjk7989` (owner) | merges to `main`, publishes `gh-pages` |
| Track sessions (cloud or the team laptop) | `buckleson` | works in the fork **`buckleson/enzi-erp-backoffice`**: pushes `track/*` branches there and opens pull requests into `vjk7989/enzi-erp-backoffice`. Never pushes to the vjk7989 repo directly. |

- Before every push, check the account: `gh auth status` must show the right active account. Use `gh auth switch -u <account>` if needed.
- Never store tokens in the repo or in any Markdown file.

## 2. Machine setup (cloud or laptop)
- Node 22 and pnpm (the version is in `package.json` `packageManager`). Use Git Bash on Windows; any shell on Linux or macOS.
- Work in the fork: `git clone https://github.com/buckleson/enzi-erp-backoffice && cd enzi-erp-backoffice` (a cloud session: pick the repo **buckleson/enzi-erp-backoffice**).
- Add the founder's repo as `upstream`, read-only for you: `git remote add upstream https://github.com/vjk7989/enzi-erp-backoffice && git fetch upstream`.
- So `origin` = your fork (push here), `upstream` = the product (read `main` and your inbox here).
- `pnpm install --frozen-lockfile`. Never change the lockfile unless an ADR adds a dependency.
- Playwright browsers for e2e: `cd apps/web && npx playwright install chromium`. Ask the main agent first on a shared PC.
- Set `TZ=Asia/Kolkata` for tests. The vitest config sets it; do not remove it.

## 3. Worktrees, one per developer
- With Worktrunk (`wt`): `git fetch upstream && wt switch --create <branch> --base <your track branch> --no-cd --no-hooks --format json`
- Without `wt`: `git worktree add ../enzi-erp-backoffice.<branch> -b <branch> <your track branch>`
- A new worktree needs `pnpm install --frozen-lockfile --offline` (or without `--offline` on a fresh machine).
- Developer branches are short-lived. When the story is green, the orchestrator moves the commit onto the track branch (see 03) and removes the worktree.

## 4. Commands
| What | Command |
|---|---|
| Domain tests | `cd packages/domain && npx vitest run --maxWorkers=1` |
| UI package tests | `cd packages/ui && npx vitest run --maxWorkers=1` |
| One web folder | `cd apps/web && npx vitest run src/modules/<area> --maxWorkers=1` |
| Lint | `pnpm --filter @enzi/domain lint` · `pnpm --filter web lint` · `pnpm --filter @enzi/ui lint` |
| Typecheck (all) | `pnpm turbo run typecheck --concurrency=1 --force` |
| e2e (named files) | `cd apps/web && pnpm e2e e2e/<file>.spec.ts` (never `pnpm e2e -- …`) |
| Static build | `cd apps/web && pnpm build:pages && pnpm e2e:pages` (main agent only, before publishing) |

**The whole web suite runs in 6 chunks**, one at a time:
1. `src/modules/selling`
2. `src/modules/money src/modules/attention src/modules/search src/modules/reports`
3. `src/modules/buying src/modules/stock`
4. `src/modules/warehouse src/modules/making`
5. `src/data src/shell src/app` plus `next.config.edge.test.ts` (it lives outside `src`)
6. `src/modules/approvals src/modules/handheld src/modules/settings`

If you add a new top-level folder under `src`, add it to a chunk and say so on your board.

## 5. Running tests without hurting the machine
- Use `nice -n 19` and `--maxWorkers=1` everywhere.
- Give each command its own fresh log file. Never start a second copy of a running command.
- Kill only processes you started.
- **On the founder's shared PC only:** at most one heavy run at a time across all sessions. A heavy run is a full or folder-wide vitest run, a forced typecheck, e2e or a build. To take the lock:
  `until mkdir /g/enzi-locks/heavy 2>/dev/null; do sleep 30; done; echo "<track> <story> $(date)" > /g/enzi-locks/heavy/owner`
  Release it with `rm -rf /g/enzi-locks/heavy`.
- **Cloud and laptop sessions** don't need the lock: each machine is its own. Still run one heavy command at a time.

## 6. Tools
- **Code discovery:** use the code graph MCP if present, then Grep, then Read only the named lines. If `graft`, `graphify` or `headroom` are missing, note "missing: <tool>, fallback: grep" in your hand-off. Never install them.
- **Long output:** `tail -n`, `grep -n`. Never paste raw logs into reports.
- **Web research:** built-in web tools. Save sources you rely on as Markdown under `docs/benchmark/research/`. Client documents never go in the repo.
