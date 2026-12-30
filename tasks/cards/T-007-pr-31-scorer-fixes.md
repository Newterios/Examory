# T-007 #31: the scorer stops flagging classes that finish at a common deadline

Owner: Yerdaulet. Phase: 0. Depends on: T-001. Size: L. YouTrack: LMS-61 (related: LMS-38).

## Goal

Honest students who end near the closing time are scored without the comparison to peers. A pair of attempts is always compared from both sides, and a temporary database error never becomes a final wrong state.

## Read

- `ml/service/scoring.py`, `ml/service/watermark.py`, `ml/service/processor.py`, `ml/service/store.py` (branch `LMS-38-m4-quiz-core`)
- `ml/service/tests/test_service.py`
- `ml/anomaly/features.py` (read only, frozen)
- `services/quizzes/internal/domain/attempt.go`
- `docs/03_architecture/events.md`
- `documentation/architecture/services/anomaly-scorer.md`

## Do

Branch `T-007-scorer-fixes` from `LMS-38-m4-quiz-core` (#31, base `main`), pull request into that branch. First bring `origin/main` into the new branch (`git merge origin/main`): the branch of #31 has no workspace files, so without this the board, the rules, `scripts/ai/` and the git hooks are missing. If T-001 is not merged yet, stop and tell the user.

T-006 changes `services/platform`, `services/auth` and `services/grading` at the same time. The only file of its area that you touch is `services/platform/events/payloads.go` (step 2).

Measured on 400 honest synthetic attempts of the project generator: 16 flagged as generated, 393 when each cohort of 20 ends at one moment, 393 when the browser submits 0 to 1.5 s after the deadline, 276 when students press Submit within the last 60 s, 163 within 2 minutes, 79 within 5, 38 within 10. So a rule on `reason = timed_out` alone is not enough.

1. Contract: add the optional field `deadline_at` (UTC time) to `docs/03_architecture/schemas/quiz.submitted.v1.schema.json` and to `events.md`. It is the deadline of this attempt: start plus limit, capped by `closes_at`. Additive, version stays 1. All three members review it.
2. Producer: fill it from `Attempt.DeadlineAt` in `finalize()` of `services/quizzes/internal/app/service.go`, and add it to `events.QuizSubmitted` in `services/platform/events/payloads.go`. This line is the only change in platform; tell the owner of T-006.
3. Deployment order: the scorer rejects unknown payload fields, so the scorer with the new schema starts before quizzes. Write this in `ml/service/README.md`.
4. Scorer, `Scorer.score()`: before `build_features` choose the peers.
   - Target ended near its deadline, was `timed_out`, or belongs to a crowd (many attempts of the cohort in the same 5 s window): pass only the student's own attempts of this quiz, so the history stays and peer features are zero.
   - Otherwise pass own attempts and peers that did not end near their deadline.
   - An event without `deadline_at` uses `reason` and the crowd rule only.
5. Choose the length of "near the deadline" and the crowd limit by repeating the measurement above with fixed seeds. Put the measurement into a script under `ml/service/`, write the table into the README, and label it synthetic.
6. Evidence: when peers were left out, `synchronous_with` is an empty list and an added feature such as `peer_comparison: "skipped_near_deadline"` says why, so that the teacher does not read "no peers" as a result.
7. Measure what is lost: how many generated synchronous cheaters are no longer found near the deadline. Write the number into README and `events.md`.
8. Readiness, `is_ready()`: the watermark is the newest `occurred_at` of all groups, so an event of another group makes an attempt ready before its own peers arrive. Remove this path. An attempt is ready at `received_at + 5 s + lateness`. A timeout arrives up to 7 s late (grace 2 s, sweep 5 s), so set `ANOMALY_LATENESS_SECONDS` to at least 8 in `ml/service/__main__.py` and `docker-compose.yml`. An event dated 2099 then has no effect on other attempts.
9. Bounded list, `_finish()`: more than 500 ids in `synchronous_with` make the event invalid and the signal is lost. Keep 500 ids chosen by a fixed rule and put the full number into `features.synchronous_count`.
10. Missing group, `Processor.handle()`: the envelope allows `context.group_id = null`, the table does not, and the process restarts on the same record for ever. Reject `quiz.submitted` without a group, and treat psycopg data and integrity errors as rejected records.
11. Temporary errors, `score_ready()`: every exception ends in `not_scorable`. For `psycopg.OperationalError`, including statement and lock timeouts, keep the attempt `pending` and add `tries`, `retry_at` and `last_error` to the table `attempts` with `ADD COLUMN IF NOT EXISTS`. `pending()` skips rows whose `retry_at` is in the future, so failing rows do not fill the batch of 50. Use `not_scorable` only for errors of the data, and log the error type.
12. Answer both review remarks of 22 November on #31 (late peer, more than 500 peers) with commit and test. Posting needs the user's yes.

## Done when

- `make py-test` passes with new tests: other group's event before the peer arrives (both attempts name each other), timeout sent 7 s late, 500, 501 and 502 peers up to the outbox, `group_id` null, one failing `cohort_events` call followed by success. All fail today.
- For a common end, automatic submit and spreads of 1, 2, 5 and 10 minutes, the script reports at most 16 of 400 flagged (target, equal to the spread-out case). Today it is 38 to 393.
- `make m4 && make e2e` passes, and the seeded synchronous pair of the scenario is still flagged.
- `git diff origin/main -- ml/anomaly` is empty.
- `ruff check ml/service` passes; JSON Schemas and their copies in grading agree (`make sync-schemas` changes nothing).

## Do not

- Do not edit `ml/anomaly/`, `docs/11_paper/` or `ml/experiments/inflation/results/`.
- Do not switch the published model or its thresholds. The forest stays uncalibrated, and T-115 deals with that.
- Do not score attempts again after late peers. State the limit in the README.
- Do not claim an effect on real students. All numbers here are synthetic.
