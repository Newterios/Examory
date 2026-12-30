# T-006 #31: session, admin and event-consumer defects of the Go core are fixed

Owner: Aitbek. Phase: 0. Depends on: T-001. Size: L. YouTrack: LMS-60 (related: LMS-38).

## Goal

A short database failure no longer signs a student out or loses an event. Admin operations follow the account rules of the invariants. Each defect has a test that failed before the fix.

## Read

- `services/platform/consumer/consumer.go` (all code paths here are on the branch `LMS-38-m4-quiz-core`)
- `services/auth/internal/app/session.go`, `services/auth/internal/app/admin.go` and `services/auth/internal/adapters/http/handler.go`
- `services/platform/authn/jwks.go`
- `services/grading/internal/app/service.go`
- `documentation/architecture/services/platform.md`
- `documentation/security/invariants.md`: only INV-25 to INV-28 and INV-31
- `documentation/security/private/T-006.md` (local file, ask Aitbek when it is missing)

## Do

Branch `T-006-core-fixes` from `LMS-38-m4-quiz-core` (#31, base `main`), pull request into that branch. First bring `origin/main` into the new branch (`git merge origin/main`): the branch of #31 has no workspace files, so without this the board, the rules, `scripts/ai/` and the git hooks are missing. If T-001 is not merged yet, stop and tell the user.

T-007 works in `ml/service`, `services/quizzes`, `services/platform/events/payloads.go` and the event contract at the same time; stay out of those files. Write the failing test first for each defect.

1. Consumer, `process()` in `consumer.go`. After `MaxAttempts` (10, about 51 s of waiting) any error counts as permanent, `Run()` commits the offset and the event is lost. New rule:
   - an invalid envelope and `ErrPermanent` are rejected at once;
   - an error caused by the event itself (PostgreSQL SQLSTATE class 22 or 23, or P0001 raised by a trigger) is rejected after `MaxAttempts`;
   - everything else, for example a lost connection, a timeout or a full pool, is retried without a limit with the present backoff, capped at 30 s, until the context ends. Log each retry with event id and attempt. Make the waiting injectable, so tests do not sleep.
2. Dead letter. `Config.Rejected` returns nothing, and `RecordRejected` in grading writes to the same database that may be down, so a failed write is only logged. Let `Rejected` and `RecordRejected` return an error. When it fails, retry with the same backoff and do not commit. Update the caller in `services/grading/cmd/grading/main.go`.
3. Edge case of step 2: `safeText` in `services/grading/internal/adapters/postgres/store.go` already repairs broken UTF-8, but a zero byte passes and PostgreSQL refuses it. Remove zero bytes there too. Otherwise, with step 2 in place, one odd record would stop the whole consumer for ever, because `Run` handles all partitions in one loop.
4. Edge case of step 1: `kafkax` uses `BlockRebalanceOnPoll`. During a long outage the group may give the partition to another member, and the later commit fails. The records are delivered again and `processed_events` removes the duplicates. Write a new `services/platform/consumer/integration_test.go` (tag `integration`) with two members of one group. Add an optional `RebalanceTimeout` to `kafkax.Config` (default 60 s, as now), so that the test can use a few seconds.
5. Refresh, `Service.Refresh` in `session.go`. The token is rotated first, and any error of `UserByID` revokes the session family and answers 401. Add a read-only `Lookup(ctx, tokenHash)` to `RefreshStore` in `ports.go`, the Redis adapter and the fakes. Order: look up, read the user, rotate, issue. A database error returns before the rotation, answers 503 and leaves cookie and family unchanged. Only `ErrNotFound` or an inactive user revokes the family. A reused token must still reach `Rotate`, so that reuse detection keeps working. Return a new domain error `ErrUnavailable` and map it to 503 with the code `unavailable` in `fail` of `handler.go`, which turns every unknown error into 500 today. The cookie is not cleared in this case.
6. Connections: no use case takes a second pool connection inside `InTx`. Part A of the private note names the place and the test. Add an acquire timeout in `InTx` of `services/platform/db/db.go`: `pgxpool` has no such setting, so call `BeginTx` with a context limited to 5 s. Direct pool queries outside `InTx` keep the context of the request.
7. Admin operations: rule INV-26 holds for every use case in `admin.go`. Repair and tests are in part B of the private note.
8. `UpdateUser` always leaves one active admin. Repair, lock order and tests are in part C of the private note.
9. `EnsureBootstrapAdmin`: with no active admin and an already registered address it returns "email already registered" and auth does not start. Find the account by e-mail inside the transaction with a row lock (new `Tx` method). If it is in a group, remove the membership first and publish `group.updated`, as `UpdateUser` does, because the trigger `users_member_role_guard` refuses the role change otherwise. Then make it an active admin, keep its password, write the audit action `admin.bootstrap_restored` and log a warning. Test it with a deactivated admin and with a student in a group.
10. Keys, `JWKSClient.Key` and `Ready` in `jwks.go` hold the mutex during the HTTP request. Serve a known key at once and refresh in the background with one flight. Wait only for an unknown `kid`, and never longer than `Timeout`. Keep `MinRefreshInterval`. Decide and document how long an old key set is served while auth is down.
11. Update the READMEs of platform, auth and grading where they describe retries, refresh and limits.

## Done when

- `go test -race ./...` passes in all four modules, and `make infra && make integration` passes.
- Consumer test: PostgreSQL is unavailable for longer than 60 s of test clock, then returns; the event is applied once and the offset was not committed before. Fails today.
- Consumer test: `Rejected` returns an error twice; the offset is committed only after the third call. Fails today.
- Auth test: one failing `UserByID` gives 503, and the same cookie works afterwards. Fails today.
- Auth test: `EnsureBootstrapAdmin` with the address of a student in a group gives one active admin without a group. Fails today.
- The tests of parts A, B and C of the private note pass in CI. Their names state the rule that holds.
- JWKS test: the key is cached, its TTL is over and the server hangs; 200 parallel requests with this key finish under 100 ms. Fails today.

## Do not

- Do not add a grace period for refresh tokens or a dead-letter topic. T-009 serialises tabs in the client, T-032 handles the queue.
- Do not build the wider role model or replace auth. T-036 and T-037 do that.
- Do not touch `ml/`, `services/quizzes` or `docs/03_architecture/events.md`.
- Do not describe attack steps in the pull request. Name the rule that now holds and the test.
