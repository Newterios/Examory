# T-120 A student sees a released outcome, explains and objects

Owner: Yerdaulet. Phase: 5. Depends on: T-035, T-100. Size: M. YouTrack: LMS-169.

## Goal

A teacher decides when a student learns about a review, and the student can answer it. A person reads each answer within three working days, and the final decision comes after it. Requirements: FR-352 to FR-354.

## Read

- `documentation/security/exam-integrity.md`: from signal to decision, what we tell people
- `documentation/security/privacy.md`: periods of storage, objections
- `services/grading/internal/domain/risk.go` and `services/grading/internal/app/service.go` (arrive with #31; T-035 moved them to `integrity-review`)
- `docs/02_requirements/technical_specification.md`, FR-26 to FR-28
- `documentation/security/invariants.md`, INV-07 to INV-10

## Do

1. Extend the state machine in `integrity-review`: open, dismissed, confirmed (preliminary), released, clarification, objection, final (upheld or withdrawn). Forbidden steps are refused in the domain code and by a database check. Existing reviews become confirmed or dismissed and are not released.
2. Add tables in a new migration: `outcome_release` (signal, teacher, time, text for the student), `student_reply` (id, signal, kind `clarification` or `objection`, text, created, due, answered by, answer, answered at), both append-only.
3. Teacher routes, under the address that T-035 gave the service: `POST /v1/risks/{id}/release`, `POST /v1/risks/{id}/finalize` with `upheld` or `withdrawn` and a reason, `GET /v1/replies?state=open`. Use `If-Match` and `Idempotency-Key` as the review route does.
4. Student routes: `GET /v1/me/outcomes`, `GET /v1/me/outcomes/{id}`, `POST /v1/me/outcomes/{id}/replies`. They show the decision, its reason and the student's own evidence. A foreign or unreleased id gives 404 with the same body as a missing one.
5. Remove other people from the student view: no peer attempt ids, no text or id of a matched submission, no count that names a classmate. Build it from an allow list of fields. For a plagiarism signal show only the passages of the own work.
6. Refuse `finalize` while an answer is open. After release the student has a reply period, stored as a setting. Without an answer the teacher can finalise after it.
7. Set `due` to three working days with the calendar of module academics. Put an open answer on the overdue list on day four and tell the teacher through T-100.
8. Publish `risk.outcome_released` and `risk.outcome_finalized` on `lms.reviews` with ids only. Module notifications sends "a review result is available" with a link. A signal, a confirmation or a dismissal sends nothing to the student. Remove any path from `risk.reviewed` to a student notice.
9. Return the processing state in every list and detail: pending, not enough data, abstained, failed, no signal, signal. An attempt without a stored state is "not assessed", never "no signal" (FR-28).
10. A dismissed signal is hidden from all lists except the reviewer's own history, and from teachers who grade the student later. Delete it and its evidence after the period in `privacy.md`, at the latest 180 days after the course. An appeal hold with owner, reason and end date stops the deletion of that record only.
11. Write an audit record for release, reply, opening of evidence and final decision.
12. Add plain screens for the student (outcome, own evidence, answer form) in three languages. The full desk for teachers is T-121.

## Done when

- [ ] End-to-end test: confirm, release, objection, answer, final. The student sees nothing before the release (fails today, there is no release step).
- [ ] Marker strings placed in a peer's evidence appear in no student answer, notice, URL or page source.
- [ ] Dismissing a signal creates no event, notice or entry for the student.
- [ ] `finalize` with an open answer gives 409, and an answer after the final decision gives 409.
- [ ] An answer created on a Friday before a public holiday gets the right due date.
- [ ] After every step the grade, attendance, access and defence place of the student are equal to before.
- [ ] Another teacher, a later grader, an administrator, MCP, CLI and bot tokens get no signal and no answer.
- [ ] An expired dismissed signal is gone after the job, one with a hold stays.

## Do not

- Do not add a route, event or button that changes a grade after a final decision.
- Do not group outcomes into a history of a person across courses.
- Do not put the student's text into an event, a log or a notification.
