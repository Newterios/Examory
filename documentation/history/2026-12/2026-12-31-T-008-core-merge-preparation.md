# 2026-12-31 T-008 Preparation of the merge of the platform core

Branches: `T-008-core-prep` (from `LMS-38-m4-quiz-core`, #31) and `T-008-campus-limits` (from `fix/campus-login-limits`, #69, contains the first one). Pull request: none yet. Author: Aitbek.

## Result

Everything of T-008 that does not need T-007 or a person is prepared. The core contains the present `main`, its CI follows the rules of T-002, and the required checks in the ruleset name its jobs. In #69 the campus settings reach the container, and the limits of failed logins hold also for logins at the same moment. Nothing is merged into `main`, #31 or #69. The steps that remain are in the [card](../../../tasks/cards/T-008-pr-31-69-merge-core.md).

## Changes

Branch `T-008-core-prep`:

- `.github/workflows/ci.yml`: jobs of #31 with pinned actions and tools and minimal permissions. `go mod tidy -diff` was added. The integration job no longer waits for the unit job, because GitHub counts a skipped required job as passed
- `.github/rulesets/main.json` requires the three core jobs; `scripts/ci/test_ruleset.py` compares its names with the jobs. The ruleset is not applied
- `.squawk.toml`, `supply-chain.yml`: accepted Squawk findings with reason; one of them for three files until 15 February 2027
- `toolchain go1.26.12` in the four modules
- `tasks/drafts/pr-31.md`: corrected text for #31

Branch `T-008-campus-limits`:

- `services/auth`: both failure limits are checked again when a login gets its hash slot, and the result is counted before the slot is free. A failure counts also when the client has hung up. One account has at most 30 correct logins per minute. A lock never gets shorter
- `services/platform/ratelimit`: `Peek` does not refuse for ever when a counter has lost its expiry
- `docker-compose.yml`, `.env.example`: the campus settings; `auth` logs the active limits at start
- `services/auth/README.md`, `documentation/operations/platform.md`, `runbooks.md`: which address counts behind a proxy

## Decisions

- Squawk wants `lock_timeout` in each file. `services/platform/db` sets it on every connection that the migrator uses, so the rule is off with this reason.
- The integer columns of the first migrations stay, because an applied file cannot change. Before staging keeps data (T-017) somebody changes them to bigint or adds an ignore comment. After 15 February 2027 the check fails until this is done.
- The bound of correct logins was not in the card. #69 removed every limit for them, and each login writes a session, an audit row and an event. Rejected: a limit by address, because it stops a class.
- `NOW.md` was not changed, because T-004 rewrites the state documents at the same time.

## Checks

| Check | Result |
|---|---|
| New tests of the limits before the repair | failed: 200 passwords checked instead of at most 13 (address) and 8 (account); 200 correct logins of one account instead of at most 33 |
| `make check` on the final code of `T-008-campus-limits` | passed |
| `make infra && make integration` | passed, 28 packages |
| `make m4 && make e2e` | passed: `TestM4Scenario`, and `TestE2EThroughGateway` of quizzes as in CI |
| 200 correct logins at one moment through the gateway of the M4 stack | all 200 answered 200 with one account, before the bound of 30 per account was added. With 200 accounts it is tested without nginx, on real PostgreSQL and Redis |
| `docker compose config` with `AUTH_CAMPUS_CIDRS=203.0.113.0/24` | shows the value in `auth`; without the change it does not |
| govulncheck, OSV-Scanner 2.8.1, pip-audit 2.10.1 on `ml/service`, gitleaks 8.30.1, actionlint 1.7.12 with shellcheck, zizmor 1.34.0 offline, ruff 0.17.8, Squawk 2.77.0 | no finding that is not accepted. pip-audit reports the `pillow` advisory in `ml/requirements.txt`, accepted by T-002 until 15 February 2027 |
| Unit tests of `ml/service` | passed, 9 tests |
| `node scripts/ai/check.mjs`, `python -m unittest discover -s scripts/ci` | passed |
| Review against the card by a fresh agent | 3 findings, corrected |
| Review by an agent as attacker | the repair holds; findings that belong to this code corrected, the others need a decision and are in a private note |
| CI on GitHub | not run, it needs a pull request |

## Left open

- The order and the remaining steps: see the card.
- A decision about the account lockout is needed before `AUTH_CAMPUS_CIDRS` is used for a real exam. The reasons are in the private note `T-008-follow-ups.md`.
- The gateway lets 300 logins of one address pass at once and then 10 per second. More students at one moment behind one address get 429 and have to repeat.
- Integration tests are skipped when their variables are missing, so CI would stay green after a rename of a variable.
