# T-063 One accepted order corrects attendance, deadlines and the defence place

Owner: Yerdaulet. Phase: 2. Depends on: T-055, T-056, T-059, T-062. Size: M. YouTrack: LMS-113.

## Goal

After the dean's office issues an order, the covered lessons, open deadlines and defence places of the student correct themselves within seconds. The teacher sees the order number and the history, and no published grade moves.

## Read

- `documentation/product/excused-absence.md`
- `documentation/architecture/decisions/ADR-010-academic-core.md`
- `documentation/architecture/decisions/ADR-018-jobs-and-long-processes.md`
- `documentation/security/invariants.md`
- `documentation/security/grade-ledger.md`, section "Indirect changes"

## Do

1. Add one consumer in `core` for `absence.excused` and `absence.excuse_revoked` from `lms.absence`. Requirements: FR-151 to FR-159 in `documentation/product/requirements/attendance.md`. It checks topic, version and the Kafka identity of the writer; an event from another producer is stored as rejected.
2. Turn the order into covered lessons once: whole days, a time range or named lessons. Hours cover only lessons that overlap them.
3. Run each effect as its own step with its own idempotency key (order id, module, object), in this order: attendance, deadlines, defence, notices. River retries a failed step. The state of each step is stored, and the page can show "in progress". Workflow software is not needed (ADR-018).
4. Attendance: write `coverage` through the interface of T-056. The first mark stays. The result is the same when the mark comes after the order.
5. Deadlines: create `adjustment` rows with the source `order` through a change set whose author is the system. The change set gives the diff and the history; the excuse itself is not an item. Only work that was open during the covered time moves, by the lost teaching days, and never onto a covered day.
6. A university setting decides whether deadlines move at once or wait as a proposal for the teacher. The design moves them at once. The setting is visible in `explain`.
7. Late state: a submission handed in late because of the absence is calculated again from the new date while its grade is not published.
8. Defence: call the use cases of T-062: release the place without an absence, turn `absent` into `excused`, create the right.
9. Quiz window that closed during the covered time: store the right to a make-up attempt for `exam`. The teacher sets the time and another variant is used. The old window stays closed.
10. Published grade with a late loss or a missed defence, a published zero included: `gradebook` creates a correction proposal for the teacher after `policy.effective_changed` or a new revision of `defence.completed`. The grade changes only through the normal correction with a second person.
11. Revocation: end the coverage, revoke the adjustments and end unused rights. Submissions and finished defences stay valid. If the group date has already passed and nothing was handed in, the teacher sets the date; the system does not make the work late by itself.
12. Order after the run is closed: no recalculation. Store the case as `needs_registrar` and show it on the list of T-065. Order after the admission list is confirmed: publish `attendance.effective_changed`, and T-065 marks the line as changed.
13. The teacher view returns "excused by order", number, date, covered lessons, original mark and moved dates. It has no reason, type of reason or link to a document. One notice per order goes to each teacher of a covered lesson, and the student gets a neutral one.
14. Measure the time from the outbox of `absence` to the last effect. Target: 10 seconds, 95th percentile.
15. Add a test scenario with synthetic data to `make e2e`: one student, one week, two lessons, one deadline, one defence, one order, then its revocation.

## Done when

- The scenario of step 15 passes. It fails today, because neither orders nor attendance exist.
- Order before mark and mark before order give equal final rows.
- The same event delivered ten times changes nothing after the first time; two overlapping orders count each day once.
- An order for week 1 leaves a deadline in week 10 of later opened work as it was; no new deadline lies on a covered day.
- An order of two hours excuses only the lessons in these hours.
- After the revocation the marks and open dates equal those before the order, and a submission made in between is still on time.
- The rows of published grades are the same before and after, and the teacher has one proposal.
- Stopping the process between two steps and starting it again finishes the rest.
- Marker words from the test request appear in no table, log, event or answer outside `absence`.

## Do not

- No write to grades, no change of a confirmed admission line, no screens (T-079, T-083).
- Do not ask `absence` for the reason, and do not add it to an event.
- Do not add Temporal.
