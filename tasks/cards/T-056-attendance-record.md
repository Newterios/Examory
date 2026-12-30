# T-056 Attendance is append-only and its percentage explains itself

Owner: Yerdaulet. Phase: 2. Depends on: T-041, T-052. Size: L. YouTrack: LMS-106.

## Goal

A teacher marks a whole group for a real lesson, and every correction stays visible with author and reason. The percentage counts only what should count and shows its own calculation.

## Read

- `documentation/product/excused-absence.md`, section "Attendance"
- `documentation/security/invariants.md`, rows INV-11 to INV-13
- `documentation/product/academic-model.md`
- `documentation/architecture/decisions/ADR-010-academic-core.md`

## Do

1. Create module `attendance`: `services/core/internal/attendance`, own schema and role. Requirements: FR-127 to FR-137 and FR-381 in `documentation/product/requirements/attendance.md`. Lessons and enrolments come from the in-process interface of `academics`.
2. Tables:
   - `mark`: lesson, enrolment, revision, value `present`, `late` or `absent`, minutes late, author, reason, time. Append-only: the runtime role has no UPDATE, DELETE or TRUNCATE, and a trigger refuses them.
   - `coverage`: order id, order number, student, covered lesson, `revoked_at`. It is written only by the use case that T-063 will call. Unique per order and lesson.
   - `makeup`: student, missed lesson, attended lesson, confirming teacher.
   - `mark_objection`: mark, student, text, state, answer, who answered.
3. `POST /api/attendance/v1/lessons/{id}/marks` takes the whole group in one call: default `present`, then single exceptions. It needs `Idempotency-Key` and the revision of the sheet, so two teachers cannot overwrite each other. An optional `marked_at` holds the device time of marks that were made without a network (T-083). It is stored beside the server time and decides nothing.
4. Refuse a mark for a student who was not in a group of the lesson on its date. A practice attended with another group is a `makeup` record.
5. `excused` is not a value of the API. Any attempt answers 422, also from a teacher and an import.
6. Corrections need a reason. A correction later than 48 hours after the mark needs a fresh passkey check, and the student gets a notice. Teachers of the group and the assistant of the group may mark; a course role without this group gets 404.
7. Compute the effective state in one view: cancelled lesson is not counted; `present` stays present; a covered `absent`, `late` or missing mark is shown as excused; a held lesson without a mark is `unmarked`. The result is the same whether the order or the mark came first.
8. Count only held lessons of the group in which the student was on the lesson date. A late joiner has no earlier lessons, a transferred student has the lessons of each group in its period.
9. The rule of the calculation is a versioned university setting: value of `late`, `excused_as` with `present` or `not_counted`, threshold. There is no built-in default, because no official rule was found. Without a rule return the counts and `rule_missing`.
10. Return the counts, the formula with numbers, the threshold, how many more lessons may be missed, and the list of unmarked lessons. With `?miss=<lesson id>` the own view returns the percentage as if this lesson were absent; nothing is stored (FR-381). Without a counted lesson return "no data", never 0 or 100. Use exact decimals.
11. `GET /runs/{id}/attendance` gives the teacher a table of students by lessons; `GET /me/attendance` gives a student own data only. Lists use `limit` and `cursor`.
12. A student can object to a mark once per revision. A teacher answers with a reason; a change is a normal correction.
13. After the run is closed every write is refused, except the case opened by a registrar in T-065.
14. Publish `attendance.effective_changed` on `lms.attendance`, key student id, with ids, old and new effective state and the rule version.

## Done when

- One call marks 30 students, and a correction leaves the first mark readable. It fails today, because no attendance code exists.
- The example of the design page gives 75 %, 90 % and 88.2 % for the three moments (20 held, 14 present, 2 late, 4 absent, 3 covered).
- A student who joins in week 5 has no lesson of weeks 1 to 4 in the count; a cancelled lesson and a holiday are left out.
- UPDATE, DELETE and TRUNCATE on `mark` fail under the runtime role.
- The generated client test of T-041 calls every write route with MCP, CLI, bot, queue, ML and admin tokens, and all are refused.
- A correction after 49 hours without a fresh passkey is refused, with it the student gets one notice.
- An objection of another student answers 404.

## Do not

- No order events and no deadlines here: T-063. No screens and no offline marking: T-083.
- No QR code. If it comes later, a scan is a claim that the teacher confirms.
- Do not decide about exam admission in this module; T-065 reads the numbers and a person decides.
