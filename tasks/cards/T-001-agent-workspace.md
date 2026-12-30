# T-001 Agent workspace (documents, skills, hooks, board) is in main

Owner: Aitbek. Phase: 0. Depends on: nothing. Size: M. YouTrack: none.

## Goal

Every session of all three members starts from the same documents, rules, skills and task board in `main`. The workspace check runs in CI and passes on a clean clone.

## Read

- `AGENTS.md` (on the branch `T-001-agent-workspace`)
- `documentation/README.md`
- `documentation/engineering/ai-tools.md`
- `documentation/engineering/git.md`
- `tasks/TEMPLATE.md`
- `.github/workflows/agent-workspace.yml`

## Do

1. Work on the branch `T-001-agent-workspace`, base `main`. The branch holds only the workspace: `AGENTS.md`, `CLAUDE.md`, `REVIEW.md`, `.claude/`, `.agents/`, `.gemini/`, `.github/copilot/`, `.githooks/`, `scripts/ai/`, `documentation/`, `tasks/`, `.github/workflows/agent-workspace.yml`, additions to `.gitignore` and `.gitattributes`. No product code changes.
2. Bring `origin/main` into the branch. Keep the existing lines of `.gitignore` and add the workspace block below them: local Claude settings, `.cache/`, `.codegraph/`, `CLAUDE.local.md`, `documentation/security/private/`, reports.
3. Check the documents against the map in `documentation/README.md`: each page of the map exists, says at the top when to read it, and links only to existing files.
4. Check the board. Each row of `tasks/BOARD.md` has one card in `tasks/cards/`, a known owner (`Aitbek`, `Syrym`, `Yerdaulet`, `all`), a known status (`todo`, `doing`, `review`, `blocked`, `done`, `later`) and dependencies that exist and form no circle. `node scripts/ai/check.mjs` does this.
5. Check the size of what every session loads. Limits in `scripts/ai/check.mjs`: `AGENTS.md` 150 lines and 9500 characters, `CLAUDE.md` 60 lines and 4000 characters, the marked block of `documentation/state/NOW.md` 40 lines and 3500 characters, visible skills 9000 characters in total.
6. Check the skills. `.claude/skills` is a committed copy of `.agents/skills`, because symbolic links break on Windows. `node scripts/ai/skills.mjs verify` compares third-party skills with commit and hash in `.agents/skills.lock.json`.
7. Try the hooks in a throwaway clone outside the working copy, after `node scripts/ai/setup.mjs`:
   - a commit message with an AI co-author line loses that line (`.githooks/commit-msg`);
   - a staged `.env` file with an invented value stops the commit (`.githooks/pre-commit`);
   - a push to `main` of a local bare repository is refused (`.githooks/pre-push`).
8. Do the two checks that are recorded as not run in `documentation/history/`: a full Claude Code session that starts with these files, and a checkout on Windows. If a teammate has to do one of them, name it in the final answer and leave it "not run".
9. Scan the branch for private things before it becomes public: secrets, e-mail addresses, server addresses, internal addresses of the university, places with personal data, details of holes that are not fixed. Such details belong to `documentation/security/private/`, which git ignores. Give each teammate the notes of the own tasks as the `README.md` of that folder describes.
10. Ask for the user's yes, then open the pull request into `main`. Another member reviews it.
11. After the merge write three lines for the teammates into the pull request: fetch `main`, run `node scripts/ai/setup.mjs` once per clone, start with `documentation/GUIDE.ru.md`. A branch that existed before gets the workspace only when it takes `main` in, so each card for an open pull request begins with this step.

## Done when

- `git show origin/main:AGENTS.md` and `git show origin/main:tasks/BOARD.md` print the files. Both fail today.
- In a fresh clone of `main`, `node scripts/ai/check.mjs` and `node scripts/ai/skills.mjs verify` exit with 0.
- The workflow "Agent workspace" is green on `main` and on one other pull request.
- A deliberately broken link in a documentation page makes `node scripts/ai/check.mjs` exit with 1. Undo it after the test.
- The three hook cases of step 7 behave as written.
- `git ls-tree -r --name-only HEAD documentation/security/private` prints nothing.
- `git log origin/main` shows no AI attribution in the commits of the branch: `sh .githooks/check-messages` passes for the range.
- `documentation/history/` has an entry with the real results, including checks that were not run.

## Do not

- Do not change `docs/`, `ml/`, `sim/`, `services/` or `docker-compose.yml`.
- Do not protect `main` or change repository settings here. That is T-002.
- Do not add a skill without the find-skill procedure, and do not install one from a catalogue.
- Do not mark a decision record as accepted. That is T-003.
