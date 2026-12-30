# T-054 One resolver computes each date and rule for a student and explains why

Owner: Aitbek. Phase: 2. Depends on: T-052, T-053. Size: L. YouTrack: LMS-104.

## Goal

One pure Go package computes the opening, due and cutoff time, attempts, time limit, late rule and defence limits for each student and assignment. The student and the teacher can ask which rule won and who set it.

## Read

- `documentation/product/academic-model.md`, sections "Deadlines are rules" and "Invariants to test"
- `documentation/product/excused-absence.md`, section "What an order does"
- `documentation/architecture/data.md`, section "Consistency"
- `documentation/security/invariants.md`

## Do

1. Create `services/core/internal/academics/domain/policy`: snapshot in, effective rows and explain steps out. No clock, database or network inside. Requirements: FR-87 to FR-94 in `documentation/product/requirements/academic.md`. A prototype was tried outside the repository and resolved the due date only; do not look for it.
2. Keep a fixed list of keys in code: `open.rule`, `due.rule`, `cutoff.rule`, `attempts`, `time_limit`, `late.policy`, `defence.required`, `defence.latest_rule`. Each key has a value schema, allowed objects and audiences, and a risk class for T-055. A key that is not in the list is refused, so no key for grades, risk signals or monitoring can appear.
3. Rules: `{lesson, week, at}`, `{week, day, at}` and an absolute time. If the group has two such lessons in the week, the rule needs `nth`. A day without teaching moves to the next teaching day and the step is explained.
4. Use three layers only: university, course version, run. Compare in this order: university lock, nearer layer, more specific object (assignment, component, run), more specific audience (subgroup, group, everyone). The layer comes before the object: in the prototype a run rule for all labs of a group was silently beaten by an assignment value of the version.
5. Two university locks can match one place, for example a component and an assignment. The more specific object wins, and the row id never decides. Test with both insertion orders.
6. Values: a missing key inherits, `reset` removes the overlay, `none` means no limit where the key allows it. A group overlay may change dates, attempts, lessons and rooms only.
7. Apply `adjustment` rows after the winner: source `order`, `accommodation`, `teacher` or `incident`, unique per source. An adjustment only gives more. Cutoff and last defence date move at least as far as the due date.
8. Excuse days: count only covered teaching days between opening and due time, then repeat until the new date is not covered itself. An absence in week 1 leaves a deadline in week 10 of work that opened later as it was. Two overlapping orders count each day once.
9. Freeze: once the due time has passed or the student has submitted, the row keeps its date, and only an adjustment can extend it. Resolve with the group of the student on the deadline date. After a transfer the student keeps the later of the two dates. No automatic step moves a date earlier.
10. Attempts, points and components when the group changes: attempts already used stay counted; points and component never depend on the group.
11. Store one row per student and assignment in `effective` with `run_revision`, `resolver_version` and sources, with CHECKs: open before due, due not after cutoff, no defence points without a defence. Recalculate per run in a River job. A student whose row is invalid keeps the last valid one and goes to an error list.
12. Endpoints: `GET /runs/{run}/assignments/{key}/effective` and `/explain?key=due`. A student sees own data and public reasons only. Sentences come from templates in Kazakh, Russian and English. Implement the deadline part of `DayImpact` (T-050) and of the lesson plan (T-052).
13. Publish `policy.effective_changed` on `lms.policy`, one event per run and assignment with the affected enrolments. Submissions compute lateness from this row and the receipt time, never at the moment of upload.

## Done when

- `explain` returns the winner, the losing candidates, the calendar step and each adjustment for the example `lab3` in `academic-model.md`. It fails today, because one row holds one fixed deadline.
- Property tests with 10,000 random cases pass for every key: order of rows, double application, overlay stays in its group, explain names the real winner, revoke restores, no automatic step to an earlier date.
- The five cases of steps 4, 5, 8 (both) and 9 have their own named tests.
- A moved lesson changes the date of open work and leaves passed deadlines and submitted work unchanged.
- A benchmark records the time for 300 students and 30 assignments on the CI runner. Target: under 100 ms for the resolver.
- The page answer, the internal interface and the event give the same time after 100 random changes.

## Do not

- No approval or diff workflow (T-055), no order consumer (T-063), no screens (T-077).
- Do not compute a deadline anywhere else, and do not let `exam` call `core` during an attempt: it copies the row with its revision.
- Do not add a fourth layer or a lock below the university level.
