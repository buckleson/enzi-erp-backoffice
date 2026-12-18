# 04. Talking through Markdown

Sessions never message each other directly. They write Markdown files and push them. Each file has exactly one writer, so the files never conflict.

## 1. The files
| File | Writer | Lives on | Read by |
|---|---|---|---|
| `docs/tracks/<x>-board.md` | track <X> orchestrator | its track branch on the fork (pushed after every change) | main agent: `git fetch https://github.com/buckleson/enzi-erp-backoffice track/<x>-<name> && git show FETCH_HEAD:docs/tracks/<x>-board.md` |
| `docs/tracks/<x>-hand-off.md` | track <X> orchestrator | its track branch on the fork | the next session of that track; the main agent |
| `docs/tracks/<x>-inbox.md` | main agent | `main` of `vjk7989/enzi-erp-backoffice` | track <X>: `git fetch upstream && git show upstream/main:docs/tracks/<x>-inbox.md` |
| `todo.md` | main agent | `main` | everyone (the overall board; one line per track) |

`<x>` is `f`, `i` or `b`.

## 2. When to read and write
- **Read your inbox** at session start, before every new story, after every PR you open, and at least every 30 minutes while you work.
- **Update and push your board** every time an agent starts or finishes, a story changes state, or you have a question. Push right away: the main agent only sees what is pushed.
- **Rewrite your hand-off** at each epic end, before your context runs out, and at session end.

## 3. Board format (`<x>-board.md`)
```
# Track <X>: <name>, board
Updated: <YYYY-MM-DD HH:MM IST> · Session: <cloud|laptop|founder-pc> · Account: buckleson

## Status
<one line: what is happening now>

## Agents now
| Agent | Model | Role | Working on | Worktree / branch | Status |

## Kanban
| Story | Size | Owner | Note | Status |
(status marker at the END: [ ] pending · [.] ongoing (note: building / edge tests / full run / fixing round n / blocked by X) · [x] done <hash>)

## Ready for review
- ENN <title>: PR #<n>, <date>

## Questions for the main agent
- Q<x>-<n> (<date>): <question>. Blocking: <story or "nothing">. My default if no answer: <default>.

## Answered
- Q<x>-<n>: <answer, copied from the inbox> (<date>)
```

## 4. Inbox format (`<x>-inbox.md`, written by the main agent)
```
# Track <X>: inbox from the main agent
## <YYYY-MM-DD HH:MM> <topic>
<instruction, answer, review finding (file:line, expected vs actual), or founder decision>
Action: <what the track must do> · Ref: Q<x>-<n> / PR #<n>
```
Newest entries go at the bottom. Don't edit or delete anything already written. Once you have acted on an entry, note it in your board's Answered section.

## 5. ADR numbers per track
| Track | ADR range |
|---|---|
| P (main) | 073–099 |
| F Finance | 100–129 |
| I Inventory | 130–159 |
| B Procurement + Warehouse | 160–189 |

Append your ADRs to `architecture-record-document.md` in the same commit as the story that needs them. If you get a rebase conflict in that file, keep both blocks. ADRs are append-only: supersede, never rewrite.

## 6. Questions and the founder
- Never wait silently. If you need a decision, write it in Questions with your default, then carry on with the default when it doesn't block. Mark it "labelled demo default" in the epic doc.
- Only the main agent talks to the founder. Its answer comes back through your inbox as "Founder decision (<date>): …".
- Two failed fix rounds on one problem: post a question that names the story, the failing test (file:line) and both fix attempts, and stop that story.

## 7. Reporting an epic done
Post on your board:
- "ready for review" with the PR number;
- the test counts;
- the founder questions;
- a three-line retrospective (what went well, what didn't, what to change).

The main agent replies in your inbox: "merged <hash>" or findings.
