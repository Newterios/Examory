# Requirements: analytics

Read this when you add a number, a chart or a report for a student, a teacher or the dean's office.

Status: planned unless the first table says otherwise. Design and definitions of metrics: [analytics.md](../analytics.md). Reason: [ADR-009](../../architecture/decisions/ADR-009-analytics-clickhouse.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

FR-29 to FR-40, FR-43 and FR-44 stay valid. Most additions below come from the seven interviews in `docs/07_analysis/user_research.md`; the finding is named in brackets.

## What exists today

| Part | State |
|---|---|
| Event consumer and store in MongoDB | in open pull request #67; its live endpoints are not ready to expose |
| Metric functions, endpoints and two prototype pages on synthetic data | in open pull request #68 |
| ClickHouse, `analytics-api` with course scope, dashboards in the web client | planned |

## Student

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-380 | must | student | `web` shall show for each course the points earned, lost and still available (F1). | The three numbers sum to the maximum of the scheme in a hand-made example. |
| FR-381 | should | student | `web` shall show what one more missed lesson does to the attendance percentage and to booked defences. | The forecast equals the real value after the lesson is marked as absent. |
| FR-382 | must | student | A recommendation shall name the topic, at most two materials and the expected time (F2). | The number of active recommendations for a course never exceeds the configured limit. |
| FR-383 | must | student | `web` shall show which of the student's data analytics uses. | The page lists every event type that the store holds for this student. |

## Teacher

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-384 | should | teacher | `notifications` shall send a weekly summary for each group with weak topics, missing work and attendance near the threshold (F8). | Each line has a reason and a suggested step; the summary fits on one screen, and names appear only after sign-in. |
| FR-385 | must | teacher | `web` shall show attendance beside results and missing work in the group view (F8). | The numbers equal those of `attendance` for the same period. |
| FR-386 | should | teacher | `web` shall let the teacher mark a support hint as handled or not useful. | The hint disappears for this period, and nothing is sent to the student. |
| FR-387 | should | teacher | `web` shall show the length of defences, waiting time and unused places of a course. | The values match the journal of the queue. |
| FR-388 | should | teacher | `analytics-api` shall export the visible table as CSV. | The export holds the same rows and rights as the page. |

## Dean's office and programme head

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-389 | should | dean's office | `web` shall list students of the officer's school whose attendance is near the threshold. | The list shows order numbers and no reason of absence. |
| FR-390 | should | programme head | `web` shall show the weeks in which a group has many deadlines in all courses. | A test group with four deadlines on one day is marked. |
| FR-391 | must | system | `analytics-api` shall hide a group value from people without access to single records when the group is smaller than a configured size. | A group below the size shows "too few students" in page and export. |

## Correct numbers

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-392 | must | system | `analytics-api` shall check the present course and group rights at every request. | A teacher who loses a group gets no data of it at the next request. |
| FR-393 | must | student, teacher | Every block shall show its data time and the number of records behind it. | With a stopped consumer the block says "late data" and keeps the last numbers. |
| FR-394 | must | system | Grades and attendance in analytics shall equal the values of their owner services. | A nightly comparison lists every difference; the list is empty in the test course. |
| FR-395 | must | system | `analytics-api` shall rebuild all aggregates from the event history. | A store built from the start of the history equals the live one. |
| FR-396 | must | system | No analytics value shall reveal an unreleased score. | The topic percentage of a student does not change before the release. |
| FR-397 | must | system | No analytics page or export shall contain risk signals. | A search for risk identifiers in all answers finds nothing. |

## Changes to the present specification

| Present | Change |
|---|---|
| Section 1, MongoDB | ClickHouse, filled from Kafka |
| FR-30 | Adds points earned and available (FR-380) |
| FR-33, FR-40 | Limit of two materials and a time estimate (FR-382) |
| FR-35, FR-36 | Adds attendance and a weekly summary (FR-385, FR-384) |
| FR-43 | The comparison of variants needs a scoring version in `quiz.submitted` and a pass threshold; until then it stays off |

Acceptance scenario: AC-23 in [specification.md](../specification.md).
