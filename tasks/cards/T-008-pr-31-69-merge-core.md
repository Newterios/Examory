# T-008 #31 and #69: the platform core with campus login limits is merged

Owner: Aitbek. Phase: 0. Depends on: T-002, T-006, T-007. Size: M. YouTrack: LMS-62 (related: LMS-38).

## Goal

`main` contains auth, quizzes, grading, the anomaly scorer, the gateway, Compose and CI. A class can sign in from one campus address.

## State

Blocked by T-007 (step 1) and the three approvals of the contract (step 3). Prepared on 31 December 2026, nothing is merged: steps 2, 4 and the merge of `main` from step 1 on `T-008-core-prep` (from the branch of #31); steps 7 to 10 on `T-008-campus-limits` (from #69, contains the first branch). What was done and checked: [history](../../documentation/history/2026-12/2026-12-31-T-008-core-merge-preparation.md).

What remains, in this order. Each pull request, merge and comment needs the user's yes.

1. Pull request `T-008-core-prep` into `LMS-38-m4-quiz-core`, merge commit. It does not need T-007 and can go first, so that T-007 gets the new CI.
2. T-007 brings `LMS-38-m4-quiz-core` into its branch and is merged there.
3. On the branch of #31: `git merge origin/main`, `go mod tidy -diff` in the four modules, `make check`, `make infra && make integration`, `make m4 && make e2e`. Three approvals of the contract, then the marks in `events.md` (step 3).
4. Fill the three `FILL` places of `tasks/drafts/pr-31.md` and replace the text of #31 with it. Two members approve, CI is green, merge #31 into `main` with a merge commit.
5. Directly after it: `T-008-campus-limits` into `fix/campus-login-limits`, base of #69 to `main` (step 6), bring `main` in, checks again, one review, merge #69. Do not leave days between the two merges.
6. Part 3 of the list below. Delete `tasks/drafts/pr-31.md`. Ask the owner for the decision described in the private note `T-008-follow-ups.md` before `AUTH_CAMPUS_CIDRS` is used for a real exam.
7. Before staging keeps data (T-017), change the integer columns named in `.github/workflows/supply-chain.yml` or add an ignore comment. The exception ends on 15 February 2027.

The ruleset with the new job names is applied only after T-157 and after the merge of #31. Before that merge the core jobs do not exist on `main`, so with the new list every other pull request waits for ever. With the present list of `main` #31 itself waits for ever, because it renames `Build and test Go services`. After T-157 the two branches exist with new commit ids: fetch them again and do not merge old copies.

## Read

- `services/auth/internal/adapters/http/handler.go` (branch `fix/campus-login-limits`)
- `services/auth/internal/app/session.go` and `services/auth/internal/password/argon2id.go`
- `docker-compose.yml`, `.env.example`, `gateway/nginx.conf`
- `docs/03_architecture/events.md`
- `documentation/state/pull-requests.md`
- `documentation/security/private/T-008.md` (local file, ask Aitbek when it is missing)

## Do

Part 1, #31: branch `LMS-38-m4-quiz-core`, base `main`.

1. Check that the pull requests of T-006 and T-007 are merged into the branch. Bring `origin/main` in. In `.github/workflows/ci.yml` keep the jobs of #31 and apply the rules of T-002 to them: actions pinned by commit, `govulncheck`, `ruff` and `pip-audit` pinned by version.
2. Set `toolchain go1.26.12` in `services/platform`, `auth`, `quizzes` and `grading` (`go.mod` line 5 still says 1.26.11, the images and CI use 1.26.12). Run `go mod tidy` in each and correct `services/auth/README.md` and `services/platform/README.md`.
3. In `docs/03_architecture/events.md` the additions are marked "draft v0.3, pending review". Ask all three members to review the contract, including `deadline_at` from T-007. Only after three recorded approvals replace the marks and the status line by v0.3 with its date. An agent cannot give or replace an approval.
4. Correct the pull request text: accounts are created by an admin, there is no self-registration. Add the results of T-006 and T-007. The text is ready in [tasks/drafts/pr-31.md](../drafts/pr-31.md); three places wait for T-007, the approvals and the last checks.
5. Run `make check`, `make infra && make integration`, `make m4 && make e2e`. After the user's yes merge with a merge commit.

Part 2, #69: branch `fix/campus-login-limits`, its base is the branch of #31. It counts only failed logins for an address: 10 per minute, 100 for campus networks.

6. Set the base to `main` and bring `main` in.
7. The campus settings never reach the container: Compose passes an explicit list of variables. Add `AUTH_CAMPUS_CIDRS`, `AUTH_CAMPUS_LOGIN_FAILURES` and `AUTH_LOGIN_FAILURES_PER_IP` to the service `auth` in `docker-compose.yml` with the defaults of `services/auth/cmd/auth/main.go`, add commented lines to `.env.example`, and log the active networks and limits at start.
8. Repair the failed-login limit and the account lockout as described in the private note. A regression test comes with the repair.
9. A correct login must not use up the budget of the address. Keep the tests for this.
10. Write in `services/auth/README.md` and `documentation/operations/platform.md`: the gateway uses the address of the direct connection. When a load balancer or CDN stands in front, nginx needs `set_real_ip_from` for exactly that proxy, otherwise all users share one counter.
11. Get one review, run the checks again, merge after the user's yes.

Part 3, after both merges:

12. Update `documentation/state/NOW.md` and `documentation/state/pull-requests.md`: `main` has services now. Name the trap for the next branches: `golang.org/x/net` is newer, so `courses`, `files`, `assignments`, `event-collector` and `notifications` need `main`, `go mod tidy` and Go 1.26.12 in their images.
13. Check that `documentation/architecture/services/` has a page for each new module; `node scripts/ai/check.mjs` requires it. The repository now passes 100 code files, so CodeGraph can be set up locally once.

## Done when

- `git ls-tree origin/main services/` lists `auth`, `grading`, `platform`, `quizzes`. None exists today.
- Both pull requests are merged, and #31 shows approvals of the two other members and a recorded contract approval of all three.
- On a clean clone of `main`, `make m4 && make e2e` ends without a failure and CI is green.
- `docker compose config` with `AUTH_CAMPUS_CIDRS=203.0.113.0/24` in the environment shows the value in the service `auth`. Today it does not.
- The regression tests of the private note pass with the real hash settings. They fail today.
- Test: 200 parallel correct logins from one address all succeed.
- `grep -rn "1\.26\.11" services` and `grep -n "pending review" docs/03_architecture/events.md` find nothing.

## Do not

- Do not merge, approve or publish anything without the user's yes, each time.
- Do not add new features to #31. Course scope comes with T-014, the web route with T-009.
- Do not squash: the branches of the other services carry the commits of #31.
- Do not remove the label "not calibrated" from any description of the signals.
