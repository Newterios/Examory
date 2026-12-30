# 2026-12-30 T-003 Architecture record and privacy

Branch: `T-003-architecture-record-and-privacy`, started from `T-001-close`. Pull request: [#73](https://github.com/Newterios/Examory/pull/73). Author: Aitbek.

## Result

Steps 6 to 8 of the card are done on the branch. An outdated document is removed and the interview table is shorter. The plan of step 8 is written and waits for the owner. Steps 1 to 5, the record of the wider scope, are not started.

## Changes

- `docs/`: one outdated document removed, the interview table of `07_analysis/user_research.md` shortened, one reference corrected
- `README.md`: repository structure follows `docs/`
- `tasks/BOARD.md`, `documentation/state/NOW.md`: T-003 is in progress

## Decisions

- The branch starts from `T-001-close` on the owner's request, so its five commits reach main with T-003.
- The privacy part goes first, on the owner's request. The history of git is not rewritten.
- The findings of the search are only in the private note.

## Checks

| Check | Result |
|---|---|
| The checks of the private note on the branch | passed |
| Test merge with each open remote branch (`git merge-tree`), number of conflicts compared with `T-001-close` | no new conflicts |
| Prototype images | looked at, sample people only |
| `node scripts/ai/check.mjs` | passed |

## Left open

- The checks of the private note on `main` can pass only after the merge.
- The owner answers the plan of step 8 with yes, no or later.
- Steps 1 to 5 are not started. The owner reported that the supervisor leaves the technical decisions to the team, so the team can accept the records itself. The date of the conversation is still missing.
