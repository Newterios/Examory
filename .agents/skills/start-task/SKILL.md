---
name: start-task
description: Start one Examory task in a fresh session. Use when the user names a task id such as T-012, pastes a task card, says "take the next task" or "бери задачу", or asks for work that has no card yet.
---

# Start a task

One session does one task. The card is the specification.

1. **Card.** Read `tasks/**/T-NNN-*.md` completely. If the request has no card, copy `tasks/TEMPLATE.md`, fill it, add a row to `tasks/BOARD.md`, and tell the user the goal and the "Done when" list in a few lines. Continue without waiting unless a point can only be decided by the user.
2. **Still true?** `git fetch origin`. Check the dependencies on the board, `gh pr list --search "T-NNN"`, and the state in `documentation/state/NOW.md`. If the work already exists or the ground has moved, say so before writing code. A dependency that is not `done`: for the repair of an open pull request in phase 0 do the steps that work on its own branch, list the steps that wait, set `blocked` with the reason in the card and do not merge. For any other task stop and tell the user which task comes first.
3. **Branch.** A card that names the branch of an open pull request is done on that branch: `git switch <branch>` (or `git worktree add ../examory-T-NNN <branch>`), then `git merge origin/main` first, because the instructions, the board and the git hooks come from main. "Base" in such a card is the target of the pull request. Every other task starts from fresh main: `git switch -c T-NNN-short-slug origin/main`. When the tree holds changes that are not yours, work in a worktree: `git worktree add ../examory-T-NNN -b T-NNN-short-slug origin/main`.
4. **Board.** Set the status to `doing`.
5. **Read little.** Open what the card lists under "Read", then the code it points to. The map is `documentation/README.md`. Search before reading; read the part, not the file.
6. **Risk check.** When the task touches sign-in, permissions, grades, attendance, exams, risk signals, files or personal data, read `documentation/security/invariants.md` before designing.
7. **Plan** in a few lines, in Russian: what changes, which contract is touched, which check proves it.
8. **Test first** wherever behaviour can be tested: see it fail for the right reason, then make it pass. For a bug, reproduce it first.
9. **Commits** are small and start with the id: `T-NNN: what changed`. No AI attribution of any kind.
10. When every line of "Done when" has evidence, use the finish-session skill.

If the task turns out larger than one session, finish a part that works by itself, write a new card for the rest, and say it.
