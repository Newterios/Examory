# T-022 #59: assignments give a fair receipt and the teacher can open the work

Owner: Yerdaulet. Phase: 0. Depends on: T-011, T-020, T-021. Size: L. YouTrack: LMS-71 (related: LMS-41).

## Goal

The time of a submission is the moment the request arrives. No transaction waits for the files service. The teacher of the course can read the submitted work and sees whose work a plagiarism signal is about. A student who changed group keeps the own receipts.

## Read

- `services/assignments/internal/service/http.go`
- `services/platform/courseaccess/client.go`
- `services/grading/internal/app/service.go`
- `web/src/components/grading/RiskReviewDetail.tsx`
- `docs/03_architecture/events.md`
- `documentation/architecture/services/assignments.md`

## Do

Branch `E-21-assignment-submissions`, base `main`. First bring `origin/main` into the branch (`git merge origin/main`): it brings `web/`, the board, the rules and the git hooks. Conflicts in `.github/workflows/ci.yml` and `scripts/dev-env.sh`: take the Garage side and add `ASSIGNMENTS_DB_PASSWORD` to the list of upgrade keys. Set `x/net` v0.64.0, `x/crypto` v0.60.0 and Go 1.26.12.

1. Late mark (`submit`, line 383). The time is taken after the lock, the file reads and the text write. A request that came 0.9 s before the deadline was marked late in a test with a slow files service. Take `at := time.Now().UTC().Truncate(time.Millisecond)` as the first statement of `submit`, before `load`, and use it for `submitted_at`, `late` and the event. Equal to the deadline is on time.
2. Transaction during HTTP (`submit`, lines 318 to 396). It stays open for up to five calls of 8 s. New order:
   - look up the stable id of student, assignment and `Idempotency-Key`. A stored receipt with the same files is returned, other files give 409;
   - authorise, check the attempt limit once, read the files with `texts`, store the text;
   - short transaction: advisory lock, look up the id again, count attempts again, insert receipt and outbox row.
   If the limit is reached in the last step, answer 409. The stored text without a receipt is harmless, a job of T-138 removes such rests.
3. Own receipts after a group change. `load` checks the current group, so a moved student gets 404 for old receipts and for a retry. For a student, `GET /v1/assignments/{id}/submissions` and the replay of step 2 select by `user_id` only. A new submission and the assignment list still need the current group.
4. Teacher list (`list`, lines 196 to 211). It reads assignments of all teachers and asks `courses` for each pair: 2 own among 400 foreign cost 401 checks. Add `TeacherCourses(ctx, teacher)` to `courseaccess.Client` for `GET /internal/v1/teacher-courses?teacher_id=` and filter with `course_id = ANY($n)` in SQL.
5. Teacher reads the work, new routes for role teacher with the course check:
   - `GET /v1/submissions/{id}`: receipt, assignment title, list of files;
   - `GET /v1/submissions/{id}/files/{fileId}`: fetch by `GET /internal/v1/files/{id}?owner_id=`, answer as attachment with `nosniff` and `Cache-Control: private, no-store`;
   - `GET /v1/submissions/{id}/text`: files joined with a line feed, the same text the worker compared, so the offsets of a match fit.
   Each read writes a row into a new append-only table `audit_log` (actor, action, target, time). A foreign submission gives 404.
   The answer of `GET /v1/submissions/{id}` also contains `text_check` from the internal status route of `integrity-scorer` (T-013): `pending`, `indexed`, `abstained`, `not_checked` with a reason, `failed`, or `unavailable` when the worker does not answer within 2 s. The page of step 9 shows it, because a missing signal is no proof (FR-28).
6. One name for the deadline: `deadline_at`, as in the API and in `submission.created`. Change `due_at` in the producer and in `assignment.published.v1.schema.json`. The event has never been released, so the version stays 1. #54 reads `due_at`, tell its author; T-023 changes it. Describe the event in `events.md`.
   In the same contract change remove `name` from `files[]` in `submission.created.v1.schema.json` (properties and required) and from the example in `events.md`. The producer sends only `file_id`, `size` and `sha256`; the receipt and the API keep the name. Get three approvals for both changes.
7. NUL and other control characters in title and instructions: 422 with the function that T-020 added to `services/platform`, today 503.
8. Whose work is it: `grading` subscribes to `lms.submissions` and stores a summary of `submission.created` (id, assignment, student, attempt, time, late) in a new migration. `GET /v1/risks/{riskId}` returns it as `submission`. Both arrival orders must work, a signal can come first.
9. Web: for `risk.plagiarism` show student id, time, late mark and each entry of `evidence.matches` with similarity and the marked passages of both texts from the route of step 5. Offsets count Unicode code points, end exclusive. Show text as text, never as HTML.
10. CI on real containers: two students upload and submit overlapping texts, the worker raises `risk.plagiarism`, the teacher sees both passages, reads the file and dismisses the signal. Build and start the images `files`, `assignments` and `integrity-scorer`.

## Done when

- Files fake with 0.7 s per call: a request 1.0 s before the deadline gives `late: false`. Today it gives `true`.
- 12 students submit against a files fake with 2 s per call, and a plain `GET /v1/assignments/{id}` answers in under 200 ms.
- 24 parallel submits with one key give one receipt and one event. With `max_attempts` 1 and two keys exactly one succeeds.
- After a group change the old receipts give 200, the retry returns the stored receipt, a new submission gives 404.
- A teacher list with 2 own and 400 foreign assignments makes one call to `courses`.
- The teacher of another course gets 404 on all three new routes, a student gets 403, and each success has an audit row.
- `git grep due_at -- docs/03_architecture services/assignments` prints nothing.
- A `submission.created` event made by the real producer has no file name.
- A 65 KiB text shows the teacher `not_checked` with a reason. With the worker stopped the page says `unavailable` and still opens.
- The CI scenario of step 10 is green, and #59 is merged after the owner's yes.

## Do not

- No editing or extending of an assignment (T-053) and no grades for submissions (T-064).
- Do not send text or file names in events.
- Do not give the web client the internal token or a direct address of the store.
