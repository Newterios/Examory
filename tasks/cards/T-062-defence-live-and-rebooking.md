# T-062 A teacher runs the defence queue and an excused student gets a new place

Owner: Yerdaulet. Phase: 2. Depends on: T-061. Size: L. YouTrack: LMS-112.

## Goal

The teacher calls students, records what happened and can work from paper when the network is down. A student with an accepted excuse or a moved lesson gets a right to choose again, and this right cannot run out while no place was offered.

## Read

- `documentation/product/defence-queue.md`, sections "Live defence", "Result and grade" and "Rebooking"
- `documentation/product/excused-absence.md`, section "Hard cases"
- `documentation/architecture/decisions/ADR-004-grade-ledger.md`
- `documentation/architecture/events-and-apis.md`

## Do

1. Work in `services/core/internal/defence`. Requirements: FR-177, FR-179 to FR-190 and FR-194 in `documentation/product/requirements/defence.md`.
2. Commands of the examiner: start the session, call, start the defence, mark absent, move to the end (once per session), finish with an outcome. Each one checks the state, writes the journal and uses `If-Match`. An illegal step answers 409. One entry per examiner and one per student can be `defending` at a time, over all sessions.
3. Table `outcome`, append-only with revisions, one row per student: `defended`, `redo`, `not_defended`, `absent` or `excused`, start and end time, examiner, submission id, "entered later". The table, the API and the event have no field for points; the schema refuses one.
4. When a defence starts, fix the last submission handed in before it. A later upload is refused for this attempt. An `offline` assignment has no submission and needs none. Call `FreezeRubric` of T-053 at the first defence of the assignment.
5. Teams: a member counts only after the own confirmation. A person is in one team per assignment. The team has one place, each member gets an own outcome. If one member is excused or missing, the others defend and that member gets an own right or an own `absent`. Joining a team never improves a drawn number.
6. `redo` closes the entry. The student may make a new one with the next attempt number, up to the number of repeats in the policy. When a session ends, open `absent` entries are closed, so they do not block a later right.
7. Table `rebooking_right`: student, assignment, cause `excuse`, `lesson_changed` or `teacher`, decision id, state `open`, `used`, `ended`, `offered_at`, `valid_until`. Use cases with tests on fixtures:
   - release entries on covered days or hours without a mark of absence, and turn an `absent` into a new revision `excused`;
   - moved lesson: the student keeps the place and may use a right; cancelled lesson: all entries are released and each student gets a right;
   - teacher's decision with a reason, in the journal;
   - revoked order: an unused right ends, a finished defence stays, and the teacher is told.
   The same cause delivered twice gives one right. T-063 connects these use cases to the order events.
8. Make-up places are offered first to holders of a right. Unused ones join the normal places 12 hours before the lesson and go to the waiting list first. A right works after the deadline of the work and does not expire before a place was offered. List students who hold a right and have no place for the teacher and the dean's office.
9. Store only the order id and the covered time. No reason, type of reason or document appears in tables, logs or answers.
10. Board: `GET /sessions/{id}/board` for the examiner and members of the groups of the session, everybody else gets 404. Cache one snapshot per version and add the personal part apart. Server-sent events say only "changed" and close when the right or the session of the viewer ends. Names or numbers only: a setting, until the owner decides.
11. `GET /sessions/{id}/print` returns a printable list with order, student, work version and empty fields for the outcome. Outcomes typed in afterwards carry "entered later" and the real author.
12. Publish `defence.completed` and `defence.rebooking_granted` on `lms.defences` with a sequence per student and assignment, so that `gradebook` can ignore an older message. Call the priority route of T-058 for the files of sessions that start within a day.

## Done when

- A session with 25 entries runs from start to end through the API, and the journal holds each step. It fails today, because no live queue exists.
- Every illegal pair of states answers 409, from a table test.
- An upload after the start does not change the defended submission.
- A schema test rejects `points` in the outcome and the event, and 1,000 outcomes leave the tables of `gradebook` unchanged.
- An unconfirmed member has no place and no outcome; with one excused member the others keep the place.
- A student without a right cannot take a make-up place; a right works one day after the deadline of the work.
- A right whose end date has passed is still open when no place was offered, and it is on the list.
- An outsider gets 404 for board, stream, print list and draw.

## Do not

- No grades or points (T-064), no order events (T-063), no screens (T-080, T-081).
- Do not write attendance from the queue.
- Do not zero a grade because a defence is missing.
