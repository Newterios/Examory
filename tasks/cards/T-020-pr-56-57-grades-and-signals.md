# T-020 #56 and #57: teacher grades and plagiarism signals are merged

Owner: Yerdaulet. Phase: 0. Depends on: T-014. Size: M. YouTrack: LMS-69 (related: LMS-51, LMS-41).

## Goal

A teacher publishes and corrects a grade without overwriting a newer one by accident. A student who changed group still sees the own grade. Invalid characters give a clear error. Plagiarism signals are stored and can be reviewed, and after that the text worker of #48 is switched on.

## Read

- `services/grading/internal/app/grades.go`, `services/grading/internal/app/scope.go`, `services/grading/internal/app/service.go`
- `services/grading/internal/domain/grade.go`
- `documentation/security/invariants.md`
- `documentation/architecture/services/grading.md`

## Do

#56 is branch `E-09-teacher-grades`, #57 is `E-12-submission-risk-review` on top of it. Base of both is `main` after T-014. First merge `origin/main` into each branch, #56 first.

1. Lost correction (`grades.go`, `SetGrade`). It always writes the next revision, so a teacher with a stale page replaces the grade of a colleague without a warning.
   - `GET /v1/attempts/{attemptId}/grade` returns `ETag: "v<revision>"`, the same form as the risk review.
   - `PUT` with an existing revision needs `If-Match`: missing gives 428, different gives 412 with the current revision in the detail. The first grade needs no header; `If-Match` without any revision gives 412.
   - Order: idempotency replay first, then `If-Match`. A repeated request with the same key and body still gets its stored answer after a newer revision exists.
   - Keep the comparison under the row lock of `LockGrade`.
2. Own grade after a group change (`GetGrades` calls `authorize`, `scope.go:24-27`). The current group must equal the group of the attempt, so a moved student gets 404 for all earlier attempts. For a student check only `p.UserID == a.StudentID` and skip the course and group check. Teachers keep the full check. History stays teacher only.
3. No HTTP inside a transaction: `SetGrade` and `GetGrades` ask `courses` while the attempt is locked. Read the attempt first, its course and group never change, call `authorize`, then open the transaction. T-014 did the same in quizzes.
4. Control characters (`grade.go`, `Validate`). A NUL character passes, PostgreSQL refuses it and the answer is 500. Reject every control character except tab, line feed and carriage return with 422 `invalid_feedback`. Put the check into one exported function in `services/platform` (for example `httpx.CleanText`) with a table test, and use it for the review comment too. T-022 uses it for assignments. Aitbek reviews the platform part.
5. The comment in `0001_init.sql` about grades is out of date. An applied migration is never edited, so the correction goes into `services/grading/README.md`.
6. #57: migration `0003_plagiarism.sql` ties `risk.plagiarism` to target `submission`. Check the merge with #56 once more and run `make sync-schemas`.
7. Switch on the text worker. `Service.Ingest` acknowledges a risk type it does not know and marks the event as processed, so signals sent before #57 would be lost for good. Therefore:
   - only after #57 is in `main`, turn on `integrity-scorer` in Compose in a separate small pull request;
   - add `depends_on: grading: condition: service_healthy` to it;
   - add an integration test that sends a schema-valid `risk.plagiarism` through Kafka, waits for the row in `risks`, and reviews it.
8. `grade.assigned` is a new event in the contract. Get three approvals. It has no `student_id`, the consumer joins by `target_id`; T-031 closes this gap.

Regression tests: `app/grade_test.go` for steps 1, 2 and 4, the store test on real PostgreSQL for two teachers at once, the M4 scenario for the header.

## Done when

- Teacher A reads revision 1, teacher B publishes revision 2, A saves with `"v1"` and gets 412. Today A's old value becomes revision 3.
- After a move to another group `GET /grade` of the student gives 200, `GET /grade/history` gives 403, and another student gets 404.
- Feedback with a NUL character gives 422. Today it gives 500.
- In a test with a slow `courses` fake no transaction is open during the call.
- `make check`, `make integration`, `make m4 && make e2e` pass. The scenario still proves that a review creates no grade.
- #56 and #57 are merged after the owner's yes, then the worker, in this order.

## Do not

- No grades for submissions, no rubric, no export. The schema allows `submission`, the API does not. See T-053, T-064 and T-082.
- No link from a signal to a grade, in no direction.
- Do not start the worker before #57. Showing whose work a plagiarism signal is about belongs to T-022.
