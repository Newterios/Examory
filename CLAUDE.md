@AGENTS.md

## Claude Code only

- The SessionStart hook prints branch, state, last sessions and tasks in progress. The Stop hook asks once for a history entry when files changed and none was written.
- Code questions: when `.codegraph/` exists, ask `codegraph explore "<symbols or question>"` before grep. Use the language server for definitions and references. Read whole files only when you will change them.
- A task sized L, or one that changes a contract, permissions or data, starts in plan mode. For a long run set `/goal` to the "Done when" list of the card.
- Independent tasks run in parallel in worktrees: `claude --worktree T-NNN-slug`, then `git branch -m T-NNN-slug`, because the command adds a prefix to the branch name. Two sessions never edit the same files.
- After risky work start the `reviewer` agent with the card and the diff. For sign-in, grades, attendance, exams, files, MCP or bot changes also start the `attacker` agent.
- Subagents are for work that can run in parallel or floods the context. A task you can do in a few calls stays here.
