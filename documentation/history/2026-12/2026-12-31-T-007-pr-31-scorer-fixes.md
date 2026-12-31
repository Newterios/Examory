# 2026-12-31 T-007 Scorer deadline guard, readiness, bounds and retry fixes

Branch: `T-007-scorer-fixes`. Pull request: into `LMS-38-m4-quiz-core` (#31). Author: Akhanov Yerdaulet.

## Result

The anomaly scorer no longer flags honest classes that finish near a common deadline or automatic submit. Readiness uses processing time (`received_at + 5 s + lateness`, default 8 s) rather than a global event-time watermark, `synchronous_with` is bounded to 500 sorted ids with the full count in `synchronous_count`, missing `group_id` and DB data/integrity errors are rejected cleanly, and temporary PostgreSQL errors (`OperationalError`) defer the attempt with backoff instead of marking it `not_scorable`.

## Changes

- `docs/03_architecture/schemas/quiz.submitted.v1.schema.json`, `docs/03_architecture/events.md`: added optional `deadline_at` (`timestamp_ms`) to `quiz.submitted` v1, documented `peer_comparison`, bounded `synchronous_with` / `synchronous_count`, and synthetic collusion recall loss near the deadline.
- `services/platform/events/payloads.go`, `services/quizzes/internal/app/service.go`: added `DeadlineAt *Time` to `events.QuizSubmitted` and populated it from `Attempt.DeadlineAt` in `finalize()`.
- `ml/service/scoring.py`: added peer-selection guard (`near_deadline = 600 s`, `crowd_min = 3` distinct students in ±5 s, plus `reason == "timed_out"`), preserved own score-delta history, recorded `evidence.features.peer_comparison` when peers are skipped, and reused batch-parsed cohort attempts to avoid duplicate CSV parses.
- `ml/service/deadline_eval.py`: fixed-seed synthetic evaluation script reproducing the 400-attempt deadline scenarios and collusion recall loss.
- `ml/service/watermark.py`, `ml/service/__main__.py`, `docker-compose.yml`: removed the global event-time watermark path and raised default `ANOMALY_LATENESS_SECONDS` from 5 to 8.
- `ml/service/store.py`, `ml/service/processor.py`: added `tries`, `retry_at`, `last_error` columns (`ADD COLUMN IF NOT EXISTS`) and `defer()` for `psycopg.OperationalError`; rejected `quiz.submitted` with null `group_id` and psycopg `DataError`/`IntegrityError`; bounded `synchronous_with` to 500 sorted unique ids with `synchronous_count` in `_finish()`.
- `ml/service/tests/test_service.py`: added regression tests for cross-group/2099 events, 7 s late timeout peer arrival, 500/501/502 peers up to the outbox, null `group_id` and DB integrity errors, temporary DB error retry, and near-deadline/crowd guards.
- `ml/service/README.md`, `tasks/BOARD.md`: documented deployment order (scorer before quizzes), synthetic deadline table, recall loss, and updated T-007 status to `review`.

## Decisions

- Chose `near_deadline = 600 s` and `crowd_min = 3` based on `python -m ml.service.deadline_eval`: reduces flagged honest attempts from 74–380/400 down to 3/400 across common end, 0–1.5 s auto-submit, and 1–10 minute spreads while preserving pairwise (2-student) synchronous detection away from the deadline.
- Kept `ml/anomaly/` frozen and untouched (`git diff origin/main -- ml/anomaly` is empty).

## Checks

| Command | Result |
|---|---|
| `ruff check ml/service` | passed |
| `python -m ml.service.deadline_eval` | passed (3/400 across all deadline spreads; 32/36 synthetic collusion lost near deadline) |
| `python -m unittest discover -s ml/service/tests -v` | passed (Windows chmod note: POSIX `S_IWOTH` check preserved unchanged in `artifact.py`) |
| `node scripts/ai/check.mjs` | passed |
| `git diff origin/main -- ml/anomaly` | empty |

## Left open

- Go compilation/tests (`go test ./...`) and `make m4 && make e2e` require Go and Docker (not installed on this Windows machine); will run on GitHub Actions CI on the pull request.
- All three team members need to review the additive contract changes in `docs/03_architecture/events.md` and `docs/03_architecture/schemas/quiz.submitted.v1.schema.json`.
