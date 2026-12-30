# T-064 A teacher grades submission and defence by criterion, automatic points stay proposals

Owner: Yerdaulet. Phase: 2. Depends on: T-043, T-053, T-062. Size: L. YouTrack: LMS-114.

## Goal

A teacher enters points for each criterion of the work and of the defence, and the system adds the late loss and the component total exactly. Scores of quizzes and code tests arrive as proposals that the teacher releases for a whole group in one signed action.

## Read

- `documentation/security/grade-ledger.md`
- `documentation/product/assignments.md`, sections "Rubric", "Late policy" and "Example of points"
- `documentation/architecture/services/grading.md`
- `documentation/security/invariants.md`

## Do

1. Work in `services/gradebook`. Requirements: FR-282 to FR-290, FR-297 to FR-302, FR-306, FR-114 and FR-355 in the requirements pages `grades.md`, `assignments.md` and `integrity-and-ml.md`. Before this task the grade path accepts quiz attempts and one criterion called `total`.
2. Extend drafts and entries to the target types `submission`, `attempt` and `offline`. Store: rubric version, points per criterion, stage, submission id, late loss, due date and late rule used, scheme version. Points are integers in the minor unit of the ledger (T-042).
3. Copies from `core`: rubric version, scheme, effective due date, submission receipt, defence outcome. Fill them from events and snapshot endpoints, keep the revision of the source and ignore older revisions. No call to another service runs inside a transaction.
4. `PUT .../drafts` with `If-Match` accepts points between 0 and the maximum of each criterion. An unknown criterion or a criterion of another rubric version is refused. An assistant may write drafts for own groups and never publish. Students and agents see no draft.
5. Defence points: the consumer of `defence.completed` fills a read-only table `defence_fact`. Its database role has no INSERT on drafts or entries. The form shows "defended, not graded" as a list per group.
6. Missing parts are states: missing, not checked, excused, not needed, zero. Nothing becomes zero by itself. With a required defence the total stays open until the student defends or the teacher records "not defended" with a confirmation. With an optional one apply `bonus` or `scaled` from T-053.
7. Late loss: a share of the earned work points for each started 24 hours, up to the largest loss. It never reduces defence points and is stored apart from the raw points.
8. Totals: a pure function over the scheme tree with `weighted`, `points`, `best_of`, `leaf` and `min_percent`. Use exact decimals, round once at the place the scheme names. Return the steps, so the page can explain them.
9. `score_proposal`: target, criterion, points, source `quiz`, `code` or `import`, scoring version, state. Fill it from `quiz.submitted`; code results connect in T-091. A proposal has no field for a risk signal. Releasing a group shows a preview with exceptions (missing, changed, outside the usual range) and publishes one ledger entry per student with one batch id through the passkey step of T-043.
10. Publishing freezes the scheme and rubric of the item: call `FreezeRubric` in `core`. A later different result creates a proposal for the teacher and never changes the entry.
11. Blind first marking: the grading view of a work returns no hint that a signal exists. `integrity-review` opens signals of this work to the teacher only after the points are saved. Agree the check as a yes or no question to `gradebook` ("are points saved for this target"), without values. A change of points after a signal was opened asks for a reason and is counted.
12. Oral and offline work is graded without a submission and shows "no submission needed".
13. Publish `grade.assigned` with target type, rubric id and version, criterion points, `student_id` and revision, as fixed in T-031.
14. Add negative tests for every other client to the matrix of T-041.

## Done when

- The example of the design page gives 72 of 100, and with the loss removed 82, as a table test. It fails today, because submissions cannot be graded.
- Points above the maximum of a criterion and a criterion of another version answer 422.
- 25 proposals are published with one passkey touch and give 25 entries with one batch id; one changed value after the preview is refused.
- Replaying 1,000 `defence.completed` events creates no draft and no entry; an INSERT under the consumer role fails.
- A hand-made fixture with five components, best 5 of 7 and a minimum gives the same total to two decimals.
- Property tests: the order of criteria does not matter, the total never passes the maximum, a missing part is never counted as zero.
- With an open signal and no saved points, the grading view and the signal list show the teacher no signal for this work.
- Tokens of MCP, CLI, bot, queue, ML and admin get 401 or 403 on every write route.

## Do not

- No admission, FX or appeals (T-065), no grade screens (T-081, T-082), no code runs (T-091).
- Do not accept points in an event, and do not let a signal be a reason code.
- Do not recalculate a published grade.
