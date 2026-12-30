# Requirements: academic model

Read this when you build or test accounts and roles, the calendar, the timetable, the syllabus, week lists, deadlines, group differences, change sets or news.

Status: every requirement on this page is planned. Design: [academic-model.md](../academic-model.md). Reasons: [ADR-010](../../architecture/decisions/ADR-010-academic-core.md), [ADR-011](../../architecture/decisions/ADR-011-change-sets.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

## What exists today

| Part | State |
|---|---|
| Accounts, one role per user, one group per student | in open pull request #31 |
| Courses with modules and materials, teachers and groups of a course | in open pull request #43 |
| Check of course membership in quizzes and grading | in open pull requests #50 and #70 |
| Calendar, timetable, syllabus, group differences, change sets, news | planned |

Modules of the service `core` used below: `people` (persons, roles, groups), `academics` (calendar, syllabus, runs, timetable, assignments, policies, news), `changes` (change sets). A course run is one syllabus version taught in one term.

## People, accounts and roles

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-59 | must | registrar | `people` shall let one person hold several roles at the same time, each limited to a school, course run or group and to a period of validity. | A person who is assistant in one run and student in another can do only the allowed actions in each; a request after the end date is refused. |
| FR-60 | must | registrar | `people` shall store group membership with a start and an end date, so that a transfer closes one period and opens another without changing earlier records. | After a transfer on day D, lists before D show the old group and lists from D show the new one. |
| FR-61 | must | system | `people` shall give the teaching assistant, dean's office, registrar and programme head the rights of the table in [access.md](../../security/access.md) and refuse every other action. | A generated matrix of role, route and object of another person gives the expected answer in every cell. |
| FR-62 | must | everybody | `identity` shall let every person sign in with a passkey and require one from staff. | A staff account with a password alone opens no page with data of students. |
| FR-63 | should | everybody | `identity` shall accept the account of the university when the university offers a sign-in service. | A test provider signs a student in; the roles still come from `people`. |
| FR-64 | must | everybody | `web` shall list the open sessions of a person and let the person end each one. | An ended session is refused at the next request on that device. |
| FR-65 | must | administrator | `identity` shall accept a new passkey of a staff member only after a check in person and activation by a second staff member. | An administrator alone cannot give a new device access to a teacher's account. |
| FR-66 | must | everybody | `identity` shall store the consent to the use of personal data with version and time and let the person withdraw it. | The profile shows the accepted text; a withdrawal is recorded and reaches the responsible person. |
| FR-67 | must | everybody | `web` shall let a person request a copy, a correction or the deletion of their data and follow the state of the request. | A copy contains the data of this person only; each request has an answer date and a named person. |

## Calendar and timetable

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-68 | must | registrar | `academics` shall build a term calendar with one entry per date that states the kind of day and the number of the teaching week. | The test calendar for spring 2027 has no teaching on 8 March, 15 March and 21 to 23 March, the holidays named in the [law](https://old.adilet.zan.kz/rus/docs/Z010000267_). |
| FR-69 | should | registrar | `academics` shall let a working day follow the timetable of another weekday when the state moves a day off. | A Saturday marked "as Monday" gets the Monday lessons. |
| FR-70 | must | system | `academics` shall refuse a lesson on a day without teaching. | Closing a day that has lessons is refused until each lesson is moved or cancelled in the same change. |
| FR-71 | must | registrar | `academics` shall create dated lessons from a timetable entry with kind, weekday, time, weeks, room or link, teacher and groups. | An entry for odd weeks creates lessons only in odd weeks; running it twice creates nothing new. |
| FR-72 | must | registrar | A lecture for several groups shall be one lesson with one room and one attendance list. | Three groups share one lesson, and the room is taken once. |
| FR-73 | must | system | `academics` shall refuse a lesson that overlaps another one in the same room or with the same teacher. | Two parallel requests for one room give one lesson and one refusal; overlaps of a student group are listed as warnings. |
| FR-74 | must | teacher, registrar | `academics` shall let an authorised person move or cancel a lesson or change its room or teacher with a reason. | The change appears in the week view and the calendar feed, and each affected person gets one notice. |

## Syllabus and course run

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-75 | must | teacher | `academics` shall store a syllabus as structured data with learning outcomes, weekly plan, literature, policies, grading scheme, assignments and rubrics. | Every part can be read through the API; no attached file is needed. |
| FR-76 | must | system | `academics` shall refuse approval of a syllabus while the weights of one level do not sum to 100 percent, a component appears twice or a language version is missing. | 30 + 30 + 30 is refused with the reason, 30 + 30 + 40 passes. |
| FR-77 | must | programme head | `academics` shall keep an approved syllabus version unchanged and record who approved it and when. | An edit of an approved version creates a new draft; the old version reads the same as before. |
| FR-78 | should | programme head | `web` shall show the differences between two syllabus versions before approval. | A changed weight and a moved topic are both listed. |
| FR-79 | should | teacher | `academics` shall generate the syllabus PDF from the approved version in Kazakh, Russian and English. | The weights read from the PDF equal the grading scheme. |
| FR-80 | must | teacher | `academics` shall create a course run from an approved version with its weeks, grading scheme, assignments and rubrics as defaults. | A new run needs only dates, groups and staff before publication. |
| FR-81 | should | teacher | `academics` shall copy a run of an earlier term with all dates moved by teaching week. | The result lists every date that falls on a day without teaching and needs a decision. |
| FR-82 | must | teacher | `academics` shall refuse to publish a run that has a missing or placeholder date, a date outside the term, an assignment without criteria or a required defence without a lesson. | A run with a deadline in the year 2099 is refused, and the error names the assignment. |
| FR-83 | must | teacher | `academics` shall hide a material and its file in every channel until the release time set by the teacher. | One second before the time a direct request, a search and an MCP call all find nothing. |

## Weeks and deadlines

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-84 | must | student | `web` shall show a course as a list of weeks with topic, materials, assignments and deadlines and mark the current week. | A student sees every week of the run on one page at 360 px width. |
| FR-85 | must | student, teacher | `web` shall show the lessons, rooms, changes, deadlines, defence places and exams of all the person's courses in one week view with the time zone. | The next deadline is found in at most 2 clicks (target, test with at least 5 students). |
| FR-86 | should | student, teacher | `academics` shall offer a private iCalendar feed that its owner can revoke. | A moved lesson is updated and not doubled in the calendar app; the feed holds no grade, attendance or excuse. |
| FR-87 | must | teacher | `academics` shall accept a deadline as a date and time or as a rule tied to a teaching week or a lesson, and compute the date for each group. | "Start of the practice in week 7" gives each group its own date; moving the lesson moves the date. |
| FR-88 | must | teacher | `academics` shall let a teacher change dates, attempts, lessons and rooms for one group or subgroup without copying the course. | A change for one group leaves the dates of all other groups equal to those before. |
| FR-89 | must | system | `academics` shall refuse different points, criteria, weights or need for a defence for groups of the same run. | An override of the maximum points for one group is refused. |
| FR-90 | must | teacher | `academics` shall let the course lead change the whole run and another teacher only the differences of their groups. | Two teachers with different groups are tested on every field; a group of the other teacher is refused. |
| FR-91 | must | student, teacher | `web` shall show for each effective date or rule its value, the level it comes from, who set it and when. | The shown source equals the winner that the policy resolver reports, in 10,000 generated cases. |
| FR-92 | must | teacher, dean's office | `academics` shall apply a personal adjustment with its source that can only give a later date, more attempts or more time. | Withdrawing it restores the earlier values exactly; the same source applied twice counts once. |
| FR-93 | must | system | No automatic step shall move a deadline of a student to an earlier time. | A moved lesson, a changed rule and a transfer to another group leave a passed deadline and handed-in work as they were. |
| FR-94 | must | system | The web page, calendar feed, bot, MCP server and late check shall use the same stored date for one student and one assignment. | After 100 random changes all five readers return the same date. |

## Change sets and import

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-95 | must | teacher | Every change of course configuration from the web, `examoryctl`, the teacher MCP server or an import shall be a change set that shows the difference and the affected groups before it is applied. | No route changes configuration without a change set id; the history shows author, channel and approver. |
| FR-96 | must | system | `changes` shall refuse to apply a change set when its content or its effect changed after approval. | An edited change set is refused, and so is one whose result another change has altered. |
| FR-97 | must | teacher, programme head | After publication, a change that can alter a result shall need a fresh passkey check, and a change of weights, formulas or the attendance threshold shall also need a second authorised person. | Each field is tested with a click only, with a passkey and with approval by the author; only the allowed cases pass. |
| FR-98 | must | system | A change set shall never alter a published grade. | A change that would affect one creates a proposal for the teacher, and the ledger stays the same. |
| FR-99 | must | teacher | `changes` shall prepare a new change set that restores the values before an applied one. | After the undo all effective dates equal those before the first change. |
| FR-100 | should | teacher | The difference view shall warn about a deadline outside the term, on a day without teaching, before the lesson it needs or on a day when the group has three other deadlines. | Each case in the test course gives its own warning. |
| FR-101 | must | teacher | `academics` shall export and import a run as YAML files and as a CSV table of assignments by groups. | Import of an unchanged export shows no difference; an error names file and line. |
| FR-102 | should | registrar | `academics` shall import groups, enrolments and the timetable from CSV with a preview. | A second import of the same file changes nothing; a conflict with a change made by hand is listed and waits for a decision. |
| FR-103 | could | teacher | `academics` shall import sections, assignments and dates from a Moodle course backup. | The report lists every item that was not imported. |

## News

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-104 | must | teacher, dean's office | `academics` shall publish news for a school, course run or group with a publication time and an optional end time. | A student of another group does not see the item; it is absent before the first and after the second time. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-1 | Passkeys, a session list and a safe recovery are added; `identity` replaces `auth` (FR-62 to FR-65) |
| FR-2, FR-3 | One role and one group per user become several with scope and dates (FR-59, FR-60). Four roles are added (FR-61) |
| FR-4, FR-5 | Course and modules get a versioned syllabus, a run per term and release times (FR-75 to FR-83) |
| FR-7 | A deadline can be a rule and can differ by group or student (FR-87 to FR-94) |
| Section 6.3, deadline catalog | The source is the stored effective date of FR-94 |
| Proposal section 6 | Timetable data was limited to CSV import; the timetable becomes a module |

Acceptance scenario: AC-13 in [specification.md](../specification.md).
