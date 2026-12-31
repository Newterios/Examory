# 2026-12-31 T-008 Follow-up of T-007 in the scorer

Branch: `T-008-scorer-follow-up` (from `LMS-38-m4-quiz-core`, #31). Pull request: none yet. Author: Aitbek.

## Result

#35 is merged into `main` and T-007 (#82) into the branch of #31. The review of #82 found one defect and two gaps. They are repaired on this branch, and the branch contains the present `main`.

## Changes

- `ml/service/processor.py`: an unexpected error on one attempt stopped the process, and after the restart it met the same attempt again. Now this attempt is put off with a growing delay, an error is logged, and the other attempts are scored. Database errors that concern every attempt still stop the process.
- `ml/service/README.md`, `docs/03_architecture/events.md`: a quiz of 10 minutes or less has no peer comparison, and three people who work together count as a crowd. An empty `synchronous_with` with `peer_comparison` means that nobody was compared.
- `services/quizzes/internal/app/app_test.go`: `quiz.submitted` must carry `deadline_at`, for a submit and for a timeout.
- `tasks/drafts/pr-31.md`: results of T-007. State documents, the card and `anomaly-scorer.md` follow the merges.

## Decisions

- An unexpected error keeps the attempt `pending` and does not make it `not_scorable`: after the repair of the code it is scored without manual work.
- The crowd limit of 3 stays as T-007 measured it. The generator makes pairs only, so the number of missed larger groups is not known.

## Checks

| Check | Result |
|---|---|
| New test of the scorer before the repair | failed with `AssertionError` out of `score_ready` |
| Go tests without the field `deadline_at` | failed in both places |
| Unit tests of `ml/service` | passed, 16 tests |
| `ruff check ml/service` | passed |
| `quizzes`: `go mod tidy -diff`, vet, race tests without containers | passed |
| `platform`, `quizzes`, `grading` on the head of #82: vet and race tests | passed |
| `python -m ml.service.deadline_eval` on the head of #82 | same table as in the README |
| `node scripts/ai/check.mjs` | passed |

## Left open

- In the CI run of #82 the M4 scenario flagged two ordinary attempts beside the two crafted ones. The same happened on 15 November, before T-007. The end times of the ordinary attempts change with each run, so two of them can end within 5 s by chance; this cause was not proved. In a demo the signals are called not calibrated.
- `make m4 && make e2e` and the integration tests were not run on this machine. CI runs them with the pull request.
- Three approvals of the contract and two reviews of #31.
