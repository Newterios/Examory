# T-111 Students see progress and teachers see who needs help, separate from integrity signals

Owner: Syrym. Phase: 5. Depends on: T-056, T-062, T-074, T-110. Size: L. YouTrack: LMS-160.

## Goal

A student opens a course and sees what is done, how results develop, which topics are weak and what to do next. A teacher picks course, group and period and sees results, completion, missing work and the students who need help, with the reason. Requirements: FR-381, FR-383, FR-385 to FR-390, FR-393, FR-397.

## Read

- `documentation/product/analytics.md`: blocks, metrics, states, words
- `docs/04_uml/prototypes/dashboards_spec.md`, sections 3 to 5 and 7
- `documentation/web/design.md` and `documentation/web/architecture.md`
- `analytics/prototypes/student-dashboard.js` (arrives with #68): shows the blocks, its code is not reused

## Do

1. Add two pages to the signed-in application of the web workspace: progress inside the course page for the student, and a group page for the teacher. They call `analytics-api` through the web server, never from the browser with a token.
2. Student blocks: completed of all eligible materials by module (FR-30), quiz trend and released grades as two separate series (FR-31), weak topics with mastery and number of scored questions (FR-32), upcoming and overdue work with the own effective deadline from the agenda of T-074 (FR-34), recommendations with a reason (FR-33).
3. A recommendation can be dismissed or marked helpful (FR-40). Add `POST /api/analytics/v1/me/recommendations/{id}/feedback` with `dismissed` or `helpful`; repeating it changes nothing. A dismissed item does not return for the same evidence. T-112 publishes the items; until then the block says "No recommendation yet".
4. Teacher blocks: average, distribution and weekly trend with "scored students of roster" (FR-35), completion of materials, missing work after the effective deadline, and learning support with the rule that applied and its numbers (FR-36).
5. Learning support means a quiz average below 60 % over at least 3 quizzes, or at least 2 overdue required works. Take the limits from the API. When overdue work could not be checked, say so; never print 0.
6. Keep course, group and period in the page address. Default period is 30 days. `course_id` is required, and changing the course clears a group that does not belong to it.
7. Draw charts as SVG on the server with a title that states the finding, a text summary and a table with the same numbers. A missing result is a gap in the line, a real zero is a point on the axis.
8. Render the eight data quality states of `documentation/product/analytics.md` for each block on its own, so one failed block leaves the others usable.
9. Escape all text of the API. Use no `innerHTML` and no `dangerouslySetInnerHTML`: course and assignment titles are written by people. The prototypes of #68 insert such text into HTML, so do not copy their templates.
10. Define one response type for real and sample data from the OpenAPI file of `analytics-api`. Sample data lives only in tests and stories; no request parameter switches it on.
11. Put learning support and risk signals on different pages with different names. This page has no link that carries a signal, no colour of the review queue and no list sorted by risk.
12. Group view: attendance percentage from `GET /runs/{id}/attendance` of T-056 beside results and missing work (FR-385). The web server joins the two answers; the percentage is not stored in analytics.
13. Student page "What we use" (FR-383): every event type that the store holds for this student, with purpose and storage period from the register of T-047, and the time of the newest record.
14. A teacher can mark a support hint as handled or not useful for the period (FR-386). It disappears for this period, and nothing is sent to the student.
15. CSV of the visible table with the same rows, rights and small-group rule as the page (FR-388). Text that starts like a formula is written as text.
16. Defence block of a run (FR-387): length, waiting time and unused places from the `defence.*` events, equal to the journal of T-062.
17. Two lists outside the teacher page. For the programme head: weeks and days in which a group has many deadlines over all courses, from the effective dates of T-054; the limit is a setting (FR-390). For an officer of the dean's office: students of the own school near the attendance threshold, with order numbers and without a reason (FR-389); add the read route to module `attendance`.
18. The attendance forecast of T-083 stands beside the progress of the student (FR-381).

Edge cases to test: a group with no students, one student with three attempts of one quiz, a score hidden by the teacher, a student who changed group in the period, an excused student with a moved deadline, a title in Kazakh with 80 characters.

## Done when

- [ ] With the fixture course the student page shows the hand-calculated progress, trend, weak topic and deadline (AC-6; fails today, only prototypes exist).
- [ ] Replaying the same events leaves every number equal.
- [ ] A teacher of two groups filters one of them and sees its counts; a request for a foreign group shows the page for a missing object (AC-7).
- [ ] A quiz without a result shows a gap and the words "no result", and a result of 0 shows 0. Both are in one browser test.
- [ ] A course title that contains HTML tags appears as plain text on both pages.
- [ ] A lint rule fails the build when these pages use `dangerouslySetInnerHTML`.
- [ ] Every chart has a table with equal values, checked by a test. axe finds no serious problem in light and dark mode.
- [ ] No sideways scroll at 360 px and at 200 % zoom.
- [ ] A search for risk categories and `risk_id` in all answers of these pages finds nothing.
- [ ] The page "What we use" lists exactly the event types that a query finds in the store for the test student.
- [ ] The attendance in the group view equals the answer of module `attendance` for the same period.
- [ ] A test group with four deadlines on one day is marked, and an officer of another school sees none of the students.
- [ ] The CSV holds the same rows as the page for a teacher, and a hint marked as handled is gone for this period.

## Do not

- Do not show a rank, a comparison with named classmates or a forecast of failure to a student.
- Do not calculate a metric in the browser. The API owns the formulas.
- Do not add the question quality view or the variant comparison, they belong to T-112.
- Do not use the words risk or suspicious for learning support.
