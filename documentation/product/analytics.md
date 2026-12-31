# Learning analytics

Read this when you build a dashboard, define or change a metric, or show a number about learning to a student or a teacher.

Analytics answers two questions: "what should I study next" for a student and "who needs help with what" for a teacher. It never answers "who cheated".

## State on 28 December 2026

| Part | State |
|---|---|
| Specification of both dashboards and of the metrics | exists on main: `docs/04_uml/prototypes/dashboards_spec.md`, requirements FR-29 to FR-40 and FR-43 to FR-44 |
| Consumer of quiz, submission, grade and course events with projections in MongoDB | in open pull request #67 |
| Metric functions, dashboard endpoints, two prototype pages on synthetic data | in open pull request #68 |
| ClickHouse store, `analytics-api` with course scope, real dashboards in the web client | planned, phase 5 |
| Published recommendations, support lists, grade suggestions and variant signals | planned; no branch publishes them |

The live endpoints of both pull requests are not ready to expose; they return with `analytics-api` (T-110). The store also needs the full event history on first start, a student id in `grade.assigned`, one name for the deadline field (`deadline_at`, T-022), roster and material catalogue from their owners, and a CI job for Node. A score that the teacher has hidden must stay hidden in analytics too, so `quiz.submitted` needs a visibility field.

## How data flows (planned)

```mermaid
flowchart LR
  S[exam, core, files, gradebook] -->|events| K[Kafka]
  K --> CH[(ClickHouse)]
  CH --> A[analytics-api]
  R[core: roster, names, deadlines] --> A
  A --> SD[Student dashboard]
  A --> TD[Teacher dashboard]
  A -->|variant signal| I[integrity-review]
```

- ClickHouse holds events with pseudonymous ids. `analytics-api` checks course and group rights on every query and adds names only in the answer. Nobody sends free queries to the store. Reasons: ADR-009 in [decisions](../architecture/decisions/README.md).
- Aggregates can be rebuilt from the events. Every event counts once by `event_id`, and a later revision replaces the earlier value.
- Deadlines, roster and scores for a decision come from the service that owns them. A missing event never proves that work is missing.
- During an exam, analytics is the first traffic to be slowed down. Exam answers do not depend on it.

## Student dashboard

| Block | Shows | Requirement |
|---|---|---|
| Next | upcoming and overdue work with the student's own effective deadline and submission state | FR-34 |
| Progress | completed and eligible materials by course and module | FR-30 |
| Results | quiz trend and released grades in separate series; a missing result is a gap in the line | FR-31 |
| Weak topics | topic, mastery, number of scored questions, link to the material | FR-32 |
| Recommended materials | a published item with the reason, for example "42 % over 5 scored questions"; the student can dismiss it. At most two materials, with the expected time | FR-33, FR-40, FR-382 |
| Forecast | what one more missed lesson does to the attendance percentage and to a booked defence | FR-381 |
| What we use | every type of event stored for this student, with purpose and storage period | FR-383 |

A student sees only their own data and no position in a ranking. Unreleased answers and scores do not appear, and a topic percentage does not reveal them.

## Teacher dashboard

| Block | Shows | Requirement |
|---|---|---|
| Group performance | average, distribution and trend, always with "scored students of roster" | FR-35 |
| Completion and missing work | materials done; required work past the effective deadline without a submission | FR-35 |
| Attendance | the percentage from module `attendance` beside results and missing work | FR-385 |
| Learning support | students who meet a support rule, with the rule and the numbers behind it; the teacher can mark a hint as handled | FR-36, FR-386 |
| Defences | length, waiting time and unused places | FR-387 |
| Questions | difficulty, how well a question separates strong and weak results, time needed; hidden when the sample is small | planned extension |

Filters are course, group and period, and they live in the page address so a teacher can return to the same view. The default period is the last 30 days. Every chart has a table with the same numbers. The visible table can be exported as CSV with the same rows and rights (FR-388). A teacher sees assigned groups only; an administrator has no general view of student evidence.

Two lists stand outside the teacher page. An officer of the dean's office sees students of the own school near the attendance threshold, without a reason of absence (FR-389). A programme head sees weeks in which a group has many deadlines (FR-390). People without access to single records get no value for a group below the set size (FR-391).

A suggested grade (FR-37) appears in the grading screen beside the rubric with the reason for each criterion, or there is no suggestion. Only the teacher's own save creates a grade, see [assignments.md](assignments.md) and [plan.md](../ml/plan.md).

## Metrics

Thresholds come from the dashboard specification, which calls them proposed defaults. They are not measured on real courses yet.

| Metric | Definition | Not shown as a number when |
|---|---|---|
| Material progress | distinct completed eligible materials / all eligible materials | there are no eligible materials |
| Quiz result | 100 × score / maximum | maximum is zero or the score is out of range; counted as excluded |
| Group quiz average | latest submitted attempt per student and quiz in the period, averaged per student, then over students | nobody has a scored attempt |
| Grade percentage | 100 × grade / maximum of a released grade; never mixed with quiz results | the grade is not released |
| Topic mastery | points earned / points available over the latest scored answer to each question of the topic; answer time is not used | fewer than 3 scored questions |
| Weak topic | mastery below 60 % | mastery is not available |
| Late submission | submitted after the effective deadline; the exact deadline is on time | there is no deadline |
| Overdue work | required, available, effective deadline passed, no accepted submission | the owner service did not answer |
| Learning support | quiz average below 60 % over at least 3 quizzes, or at least 2 overdue required works | neither condition can be checked |

Rules for every metric:

- Periods include the start and exclude the end. Times are stored in UTC and shown for Asia/Almaty with the zone named.
- Round only for display. Compare unrounded values with a threshold.
- One course at a time. An average over several courses of a group misleads.
- An excused absence or an extension changes the effective deadline first and the metric second.
- A changed definition gets a new version, and a chart marks the date of the change.

## Data quality states

A block is in one state at a time and names it in words, because colour alone is not enough (NFR-14, NFR-15). An empty value is never drawn as zero.

| State | Meaning | What the user reads |
|---|---|---|
| Ready | complete data for the period | the number, its denominator, "data until 14:20" |
| Loading | the request is running | placeholder of the same size |
| Nothing yet | no activity or no published items | "No activity yet" and the next step |
| Not enough data | the sample is below the limit | how many are needed and how many exist |
| Partly excluded | some records are invalid | the number and how many records were left out |
| Late data | processing is behind its input, or the feed has stopped | the last numbers, a banner and the time of the last processed event |
| Not connected | an owner service or a needed field is missing | "Not available" and what is missing |
| Failed | the request failed | a retry button, no number |

"Late data" compares the end of the input with the last processed position. The time of the newest event alone cannot tell a quiet course from a stopped feed.

Targets from the specification: a dashboard loads within 2 s and a new event is visible within 60 s, both at p95 (NFR-2). Neither is measured yet.

## Separation from integrity signals

| | Learning analytics | Integrity signals |
|---|---|---|
| Question | what to learn, whom to help | what a teacher should look at in one work |
| Unit | student in a course, group, topic | one attempt or one submission |
| Place | dashboards | review queue of `integrity-review` |
| Store and rights | ClickHouse through `analytics-api` | own service, own database, own rights |
| Words | "learning support" | "signal", with a reason and a review state |
| Consequence | an offer of help | a teacher's decision; never a grade by itself |

- No dashboard, export or endpoint adds up signals per student or ranks students by risk. A detector signal does not enter a learning metric, and a low average is not a signal.
- Analytics never writes grades, attendance or access.
- Teacher views show help lists and signals on different pages, with different names and colours.

One calculation crosses the border: the comparison of pass rates of one quiz variant (FR-43, FR-44). It is about a variant and accuses nobody. The recent 7 days are compared with the 30 days before them. A candidate needs at least 10 different students in each window, the same scoring and pass threshold, and a rise of at least 20 percentage points. Otherwise the result is "insufficient comparable evidence". A candidate goes to `integrity-review`, where a teacher decides. Quizzes have no pass threshold and no scoring version today, so the check stays off until both exist.

Protection of the signals is in [exam-integrity.md](../security/exam-integrity.md), storage periods and deletion in [privacy.md](../security/privacy.md).
