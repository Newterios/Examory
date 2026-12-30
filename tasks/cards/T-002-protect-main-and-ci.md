# T-002 Main is protected and CI also checks web, analytics and supply chain

Owner: Aitbek. Phase: 0. Depends on: T-001. Size: M. YouTrack: LMS-56.

## Goal

Nobody can merge red or unreviewed code into `main`. CI checks `web/` and `analytics/` as soon as these folders exist, finds every ML test, and scans dependencies, workflows and secrets.

## Read

- `.github/workflows/ci.yml` (on `main`, and on the branch `LMS-38-m4-quiz-core`, which changes it a lot)
- `documentation/state/pull-requests.md`
- `documentation/engineering/git.md`
- `documentation/engineering/testing.md`
- `.claude/rules/infra.md`

## Do

Facts on 28 December 2026: `main` has no branch protection and no rulesets. Reviews exist on 4 of 33 merged pull requests. The green checks on #63 to #68 do not touch `web/` or `analytics/`. `python -m unittest discover -s ml/tests` misses tests in other packages.

1. Put new jobs into new files, so that `ci.yml` of #31 gets few conflicts: `.github/workflows/web.yml`, `analytics.yml`, `supply-chain.yml`. Trigger all of them on `pull_request` without a branch filter, because #64 to #66 and #68 to #71 target other branches, and on pushes to `main`.
2. Do not use `paths` filters on a required check: a workflow that is filtered out stays pending for ever. The first step after checkout tests whether `web/package-lock.json` or `analytics/package-lock.json` exists; the later steps depend on it and the job ends green when the folder is missing.
3. Job `web`: one pinned Node version, 24.15 or newer (vitest 5 and jsdom 31 need this or 22.22.2 and newer), `npm ci --ignore-scripts`, `npm run lint`, `npx next typegen`, `npx tsc --noEmit`, `npm test`, `npm run build`, `npm audit --omit=dev --audit-level=high`. If a package needs its install script for the build, allow that one by name and write why.
4. Job `analytics`: `npm ci --ignore-scripts`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, the same audit. A MongoDB service container is added by T-024 together with the store tests.
5. Python tests: write `scripts/ci/ml_tests.py`. It finds each `test_*.py` under `ml/`, maps its package to a requirements file in one explicit table, runs `python -m unittest` for each group, and fails when a test file is in no group. Known packages outside `ml/tests` in open pull requests: `ml/service/tests` (#31, #42), `ml/replay` (#41, the parity test needs `ml/service/requirements.txt`), `ml/moodle` (#46), `ml/experiments/behavior` (#51), `ml/integrity_service` (#48, needs PostgreSQL), `ml/proctoring` (#45).
6. Supply chain, versions checked on 28 December 2026, look for newer ones first: OSV-Scanner 2.7.1 for Go, npm and Python; zizmor 1.33.1 for workflows; gitleaks for secrets with the full history of the pull request; Squawk 2.75.0 for `services/**/migrations/*.sql`. Each tool ends green when its input does not exist yet.
7. Pin every action by full commit hash with the version in a comment, also in the present `ci.yml`. Pin `ruff`, `govulncheck` and `pip-audit` by version; today `ruff` and `govulncheck` (#31) are installed as the latest. Set `permissions: contents: read` and `persist-credentials: false`.
8. Prove each new check on a throwaway branch: a failing web test, a type error, an unmapped `test_*.py`, an unpinned action. Test the secret scan only locally, with an invented value that is never pushed. Delete the branch afterwards.
9. Prepare the protection of `main` as a ruleset and show it to the owner: pull request required, one approval from another member, stale approvals dismissed after a push, required checks by their job names, conversations resolved, no force push, no deletion, no bypass. Apply it with `gh api` only after the owner's yes. Changes of `docs/03_architecture/events.md` and `docs/03_architecture/schemas/` need all three members; GitHub cannot count that here, so it stays a written rule in `documentation/engineering/git.md`.
10. Correct the sentences in `documentation/engineering/git.md`, `documentation/state/NOW.md` and `README.md` that describe protection and review.

## Done when

- `gh api repos/Newterios/Examory/rulesets` returns an active ruleset for `main`. It returns none today.
- A direct push to `main` is refused by GitHub, tested with an empty commit from a clone whose local hooks are off.
- A pull request with a broken web test shows a red required check and cannot be merged.
- `python scripts/ci/ml_tests.py` fails for a new test file in an unknown folder and passes on `main`.
- zizmor reports no high finding, and `grep -rnE 'uses: .*@v[0-9]' .github` finds nothing.
- OSV-Scanner and gitleaks run on a pull request and their result is visible there.
- On `main` without `web/` and `analytics/` all jobs are green.

## Do not

- Do not change repository settings, secrets or Actions permissions without the owner's yes in the chat.
- Do not fix findings inside open pull requests here. Each has its own task; list what the scanners report.
- Do not make a check optional to get a green run. An accepted advisory gets an entry with reason and end date.
- Do not add image signing or deployment. That is T-046 and T-145.
