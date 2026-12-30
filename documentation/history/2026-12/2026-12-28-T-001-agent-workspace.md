# 2026-12-28 T-001 Agent workspace

Branch: `T-001-agent-workspace`. Pull request: [#72](https://github.com/Newterios/Examory/pull/72), merged as c5d02ff. Author: Aitbek.

## Result

The repository has one source of instructions for every AI tool, a living documentation, a specification that continues the approved one from FR-59 to FR-419, a task board with a card for each task, a library of checked skills, and hooks that keep AI attribution and secrets out of git. No product code was changed.

## Changes

- `AGENTS.md`, `CLAUDE.md`, `REVIEW.md`, `.claude/`, `.agents/`, `.gemini/`, `.github/copilot/`: instructions, path rules, two review agents, 11 visible skills, 34 library skills with commit, licence and hash
- `.githooks/`, `scripts/ai/`: commit, push and secret guards; checks of documents and skills; quiet runner; dry run of merging
- `documentation/`: state, history, product, architecture, security, engineering, web, ML, operations
- `tasks/`: board, cards, merge order
- `.github/workflows/agent-workspace.yml`: the same checks in CI
- `README.md`: the new folders and the way tasks are tracked
- `.agents/library/security/security-audit`: patched after an automated review. A file path chosen by the author of a foreign pull request could carry text into the review prompt. Checked with a hostile path: accepted before, refused now. It is for reviews by hand only: its CI examples are removed, because the author of a change can make it skip files. Its gate lost critical findings when a file name held invisible characters or double spaces, had a similar decoy file, or was longer than 400 characters; fixed with three tests. The first of these fixes had two holes of its own, found by the next automated review. The other scripts of this skill were not checked as a whole

## Decisions

- The design has no limit of one or two servers. Owner decision, [ADR-001](../../architecture/decisions/ADR-001-no-server-limit.md), the supervisor agrees, as the owner reported on the same day.
- YouTrack mirrors the task board on the owner's request. An agent changes it only when the user asks and never deletes an issue. Branches keep the T number.
- 145 issues (LMS-56 to LMS-200) were created for the cards on 28 December 2026. T-009, T-010, T-012, T-014 and T-017 use the issues that existed before. T-001 has none, it was finished. Hours, dates and status of the older issues were not changed. Each card names its number.
- `docs/` stays the formal, approved set. `documentation/` is the living one.
- SpannerCG was not installed: it is derived from CodeGraph, which is already used, and needs a Spanner database. Reasons in [ai-tools.md](../../engineering/ai-tools.md).
- Popular catalogues are not trusted for skills after the malicious campaign of December 2026. Skills are copied at a fixed commit after a full read. 55 were read, 21 rejected.
- `.claude/skills` is a committed copy, because symlinks break on Windows.
- Excused absence: attendance changes only through a recorded decision of the dean's office. The teacher sees the order, never the medical reason.

## Checks

| Check | Result |
|---|---|
| git hooks, 12 cases in a throwaway repository | passed |
| Claude hooks, 19 cases with simulated input | passed |
| `node scripts/ai/skills.mjs verify` | passed |
| `node scripts/ai/check.mjs` | passed |
| Codex reads the instructions, the 11 skills and picks the right library file | passed |
| The gate script of `security-audit`, 70 tests | passed |
| CI of pull request #72, 6 checks on the merged commit | passed |
| Claude Code in the desktop app loads the instructions, skills and agents; the start and stop hooks ran | passed |
| Claude Code in the terminal with these files | not run: the command line was not signed in |
| Fresh clone, and a clone with Windows line endings and without symlinks (simulated on macOS) | both checks passed |
| A real Windows computer | not run |
| Four fresh agents used the finished files and reported 60 problems | corrected; the notes with security details moved to `documentation/security/private/` |

## Left open

- YouTrack issues of the board have no hours and no due dates, because the cards have none.
- The closing commits are on the branch `T-001-close` and reach main with T-003.
- The supervisor's agreement needs a dated row in `docs/10_supervisor_feedback.md`, and `docs/` has to follow the wider scope (T-003).
- Findings about the open pull requests were confirmed by reading code and by unit tests. The complete chain through Kafka and object storage was not run.
