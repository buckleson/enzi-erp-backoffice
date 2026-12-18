# 03. Git, pull requests and merging

## 1. Branches
| Branch | Owner | Purpose |
|---|---|---|
| `main` (on `vjk7989/enzi-erp-backoffice`, called `upstream`) | main agent only | the product. Tracks never push it. |
| `track/f-finance`, `track/i-inventory`, `track/b-buying` (on the fork `buckleson/enzi-erp-backoffice`, called `origin`) | that track | the track's integration branch: one commit per green story |
| `<x>-eNN-<n>-<slug>` (e.g. `f-e3-1-company`) | one developer | short-lived; one story |
| `gh-pages` | main agent only | the published demo |

Create your track branch once, from the latest `main`:
`git fetch upstream && git switch -c track/<x>-<name> upstream/main && git push -u origin track/<x>-<name>`

## 2. Commits
- One story = one commit on the track branch. The message is `feat(<area>): ENN.n <what it does>`, plus a blank line and a short body if needed. Docs-only commits use `docs: …`.
- **No attribution lines** (no Co-Authored-By, no "Generated with").
- Stage files by name. Never `git add -A` or `git add .`.
- Before committing, delete `apps/web/.vitest` and `packages/domain/.vitest` if a run left them.
- Squash fixes for the same story into that story's single commit before you push. Never put two stories in one commit.

## 3. Staying current
- At the start of every story, run `git fetch upstream && git rebase upstream/main` on the track branch, then push to your fork with `--force-with-lease`. Force-pushing your OWN track branch is allowed; force-pushing anything else is not.
- Re-cut developer worktrees from the rebased track branch.
- If the rebase brought in other tracks' or main's work, rerun your story's verify **and** the shared pins below before you continue.

## 4. Shared pins (where tracks collide)
Each of these can break when two tracks both add things:
- **Menu counts:** `apps/web/src/shell/nav.test.ts` and `sidebar.test.tsx`.
- **Seed counts:** `apps/web/src/data/seed/seed.test.ts` and any `*seed*.edge.test.ts` that counts records.
- **Domain index:** `packages/domain/src/index.ts`. Append only, never reorder.
- **Permissions:** the permission list and the role tests.
- **localStorage keys:** `enzi:v1:*`. A new repo gets a new key; check `main` before picking one.
- **ADR numbers:** see the table in 04 §5. Never reuse one.

The track that merges SECOND fixes the collision, as a spec change done by its test writer.

## 5. Pull requests: how work reaches main
1. When an epic's stories are all green on your track branch, rebase on `upstream/main`, rerun the epic's checks (and the whole-suite chunks if you touched seeds, the menu or shared domain code), and push.
2. Open one pull request per epic: `gh pr create --repo vjk7989/enzi-erp-backoffice --base main --head buckleson:track/<x>-<name> --title "ENN <epic title>" --body-file <file>` (from the fork into the product repo; keep "Allow edits by maintainers" on). The body must include:
   - The stories with their commit hashes.
   - The test counts per command.
   - Spec changes made, with the reason for each.
   - ADRs added.
   - Founder questions.
   - Anything not verified.
3. Post "ready for review: ENN, PR #<n>" on your board (04).
4. Keep working on the next epic on the same track branch only if it doesn't depend on review changes. Otherwise wait.
5. **The main agent verifies.** It reads the diff, runs the full gate (domain, ui, the 6 web chunks, lint, typecheck, the epic e2e and the existing e2e suites), and checks the docs. Then it either:
   - **Merges.** It uses rebase-merge, so each story stays one commit on `main`.
   - **Writes findings** in your inbox. You fix them (same developer, new fix round), amend the story's commit, force-push your track branch, and post "fixed" on your board.
6. Early merges: if another track waits on your epic (E3 blocks B's E21, E10 blocks F's E20), say "blocking <track>" in the PR title so the main agent reviews it first.

## 6. Never
- Push `main` or `gh-pages`, or merge your own PR.
- Rewrite history on `main`.
- Commit secrets, `.env*` files, client documents (`sources/`), build output (`apps/web/out/`) or real personal names.
