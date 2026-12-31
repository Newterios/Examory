# Branches, commits, pull requests

Read this when you create a branch, write a commit, open or merge a pull request.

## Branch

- One task, one branch, one pull request into `main`: `T-NNN-short-slug`. A YouTrack number does not change the branch name; it goes into the pull request text.
- Start from fresh `origin/main`. Work that needs an unmerged pull request starts from that branch and names it in the pull request text.
- Parallel work uses worktrees: `git worktree add ../examory-T-NNN -b T-NNN-slug origin/main`, or `claude --worktree T-NNN-slug`, which names the branch `worktree-T-NNN-slug`: rename it at once with `git branch -m T-NNN-slug`.
- A card that repairs an open pull request names its branch. Work on that branch, do not create a new one: `git switch <branch>`, then `git merge origin/main`, because the instructions, the board and the git hooks come from main.

## Commit

- Small, complete, tests green. Subject: `T-NNN: what changed`, up to about 70 characters. The body says why when the diff does not.
- No AI attribution of any kind. The `commit-msg` hook removes such lines, `pre-push` stops what slipped through, CI checks again. Turn the hooks on once per clone: `node scripts/ai/setup.mjs`.
- `pre-commit` stops secrets, `.env`, keys and files over 5 MB. If it stops a real secret, treat it as leaked: replace it even though the commit failed.

## Pull request

Opened only after the user's yes. The text has four parts:

1. What a user or developer gets.
2. How it was checked: commands and results.
3. What is not done or not verified.
4. Task link, and for a contract change the list of affected consumers.

At least one other member reviews a pull request before merge. Changes of `docs/03_architecture/events.md` and `docs/03_architecture/schemas/` need approval from all three members; GitHub cannot count a three-member review by path in this ruleset, so the team enforces it by rule. The author does not merge without the required reviews.

## Protection of `main`

The `main` branch ruleset is defined in [`.github/rulesets/main.json`](../../.github/rulesets/main.json) (prepared in T-002, not active yet). It is applied after [T-157](../../tasks/cards/T-157-git-history-cleanup.md), because it refuses the force-push of that task, and only with the owner's yes. Its rules are:

- Pull request required before merging into `main`; direct pushes are refused.
- At least one approving review from another member; stale approvals are dismissed after a new push; the last pusher cannot approve alone.
- All review conversations must be resolved.
- Required GitHub Actions checks (by job name) must pass: `ci.yml`, `agent-workspace.yml`, `web.yml`, `analytics.yml` and `supply-chain.yml`. None of them uses a `paths` filter, so every check finishes green when `web/`, `analytics/` or SQL migrations are not present yet. A required job has no `if` and no `needs`, because GitHub counts a skipped job as passed. `scripts/ci/test_ruleset.py` checks this and compares the names in the ruleset with the jobs.
- Force pushes and branch deletion are blocked, with no bypass actors.

## Order of merging

`node scripts/ai/prs.mjs` lists open pull requests. `node scripts/ai/prs.mjs --train` simulates merging them in the order of `tasks/merge-order.txt` and shows conflicts without touching any branch. A clean simulation does not prove that the result compiles: Go modules pin their own dependency versions, so run `go mod tidy` and the checks after each merge.

## Do not

- push to `main`, force-push a branch somebody else works on, rewrite published history;
- put unrelated clean-up into a task;
- edit files of another open pull request without telling its author.
