# T-014 #50 and #70: access follows course membership and answers are saved when courses is down

Owner: Yerdaulet. Phase: 0. Depends on: T-013. Size: L. YouTrack: LMS-52.

## Goal

A teacher sees quizzes and signals only of assigned courses, a student only those of the own group. A student who has started an attempt can finish it while the service `courses` is slow or down.

## Read

- `services/platform/courseaccess/client.go` and `services/platform/courseaccess/page.go` (branch `fix/course-check-at-start`)
- `services/quizzes/internal/app/service.go` and `services/quizzes/internal/app/scope.go`
- `services/grading/internal/app/service.go` and `services/grading/internal/app/scope.go`
- `services/grading/integration/m4_e2e_test.go`
- `documentation/security/access.md`
- `documentation/architecture/services/quizzes.md`
- `documentation/security/private/T-014.md` (local file, ask Aitbek when it is missing)

## Do

#70: branch `fix/course-check-at-start`, base `E-10-course-access`. #50: branch `E-10-course-access`, base `main`. First bring `origin/main` into #50 (it brings #43, #48 and the workspace files), then the result into #70. Fix #70, merge it into #50, then finish #50.

Part 1, #70, file `services/quizzes/internal/app/service.go`:

1. No HTTP call inside a transaction. `GetQuizForStudent`, `UpdateQuiz`, `Assign` and `ListAssignments` still ask courses inside `InTx` and hold one of 20 connections for up to 2 s. Follow `StartAttempt`: read in a short transaction, close it, ask courses, open the second transaction, and check there again what may have changed (owner, status, course id, revision of the draft).
2. Running attempt. `GET /v1/quizzes/{id}` answers 503 while courses is down, although the web client finds the attempt only through `active_attempt_id`. When the student has an active attempt, return the page without asking courses.
3. Moved student. `ownsAttempt` in `scope.go` also requires the group of the token, so a student who changes the group loses the running attempt and all earlier results, against FR-15. Check only the owner for reading, showing, saving and submitting. Starting an attempt keeps the group check. Change the test "moved to another group" and write the exception to FR-3 into `documentation/security/access.md`.

Part 2, #50:

4. One odd id. Course ids that are no UUID (`c_m4`, `c_it`, `replay_...` exist in test data) make courses answer 400, the client reports "unavailable", and `Visible` ends the whole list with 503. In `Client.Allowed` a course, teacher or group that is no UUID is "not allowed" without a call. In quizzes `course_id` must be a UUID (422), and an admin who saves a draft needs an existing course. Change the test data to real courses.
5. Use the answer of T-012: `allowed` for students. `Assign` uses `member`, so a teacher can prepare a quiz in a draft course.
6. Grading in transactions. `GetRisk` and `Review` call courses while the row is locked. Move the check out as in step 1. The audit row stays in the transaction that reads the evidence.
7. List of signals. `ListRisks` reads all signals of the platform and asks for each course. Fetch the courses of the teacher once with `GET /internal/v1/teacher-courses` and filter in SQL with `course_id = ANY(...)`; the index `risks_course_idx` exists. An empty list of courses returns an empty page without a query. The list query selects only the columns that the list shows.
8. Old signals. Teachers see a signal or a finished attempt only while the group is enrolled. For existing signals and attempts require only that the teacher is assigned to the recorded course.
9. `CreateQuiz` asks courses again after the draft is stored, and a failure leaves a duplicate after a retry. Remove the second check. For the other author functions follow part A of the private note.
10. Client. `courseaccess` hides every cause. Read URL and token through `platform/config`, so a missing value stops the start; wrap status, timeout and bad body into the error and log it without the token. Clients still get 503 `courses_unavailable`.
11. A teacher is linked to a course and not to single groups in it, while the specification says "assigned courses and groups". Record this simplification in `documentation/security/access.md`; T-040 adds the relation.
12. Correct the READMEs of quizzes ("there is no `courses` service yet") and grading (students cannot read published grades yet; admin gets 403 for one signal). Describe `courseaccess` in `services/platform/README.md`; Aitbek reviews this part.
13. Get one review for each. After the user's yes merge #70 into `E-10-course-access`, then #50 into `main`, with merge commits.

## Done when

- Test: the checker fails when it is called while a transaction is open, for every method of both services. Fails today.
- Integration test with a courses stub that hangs: 100 students open the quiz page, and saving an answer of a running attempt stays under 200 ms (target; the review measured 10 s).
- Test: courses is down, and a student with a running attempt gets the quiz page with `active_attempt_id`. Fails today.
- Test: a student moved to another group finishes the attempt and reads old results, but cannot start a quiz of the old group. Fails today.
- Test: a list with one signal of course `c_m4` returns the other signals with 200. Today 503.
- Gateway test in `m4_e2e_test.go`: a second teacher gets 404 for quiz and signal, a student of a second group gets 404 for the quiz, a student in an archived course cannot start.
- The tests of the private note pass.
- `make check`, `make integration` and `make m4 && make e2e` pass, and both pull requests are merged.

## Do not

- Do not grant access when courses does not answer. Only owner checks of an existing attempt work without it.
- Do not change grades, reviews or the content of a signal in this task.
- Do not add OpenFGA or a local copy of memberships. T-040 decides that.
- Do not merge #50 without #70 inside: #50 alone stops saving when courses hangs.
