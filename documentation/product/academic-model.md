# Academic model

Read this when you work on the calendar, timetable, syllabus, grading scheme, deadlines or differences between groups, or when you need the exact rule that decides a date.

## State on 28 December 2026

| Part | State |
|---|---|
| Course with modules and materials, teachers and groups of a course | in open pull request #43; modules are one JSON column, access checks are in #50 |
| Groups | in open pull request #31: at most one group per student, stored in `auth` and copied into the token |
| Quiz window per group; assignment with a deadline for one group | in open pull requests #31 and #59, in this order |
| Everything else on this page | planned, module `academics` of `core` (the planned main Go service), phase 2 |

A throwaway prototype on PostgreSQL 18.6 and Go checked the main ideas. It resolves only the due date and is not in the repository. Its review found errors; the rules below include the corrections.

## The objects

```mermaid
flowchart LR
  CO[Course] --> V[Course version]
  V --> R[Course run]
  CA[Calendar] --> R
  R --> G[Group]
  G --> E[Enrolment]
  R --> S[Series]
  S --> L[Lesson]
  CA --> L
  R --> K[Component]
  K --> A[Assignment]
```

| Object | Meaning | States |
|---|---|---|
| Calendar | One trimester for one degree and year of study, because the university [publishes them that way](https://astanait.edu.kz/en/academic-calendar/). Every date has one row: teaching, non-working, exam, FX retake or break, with its week number | draft, approved, superseded |
| Course | Entry in the catalogue: code, title, credits, owning unit | |
| Course version | The approved syllabus as data. It never changes after approval; an edit makes the next version | draft, submitted, approved, retired |
| Course run | One version taught in one calendar. Kind: regular, retake or summer | draft, published, teaching, exam, closed, archived |
| Group, subgroup | Who studies together in a run. A student has exactly one group in a run on any date and at most one subgroup in each set | |
| Enrolment | One student in one run. A transfer closes one date range and opens another, so history stays | active, withdrawn, completed |
| Series | A repeating lesson: kind, weekday, time or bell slot, weeks, room, teacher | |
| Lesson | One dated lesson. A lecture for three groups is one lesson with one attendance list. Two runs can share one lecture. A moved lesson keeps its id; its `sequence` grows, and `lesson_change` holds the old and new values | planned, held, cancelled |

The present public information names [three trimesters of 10 weeks and lessons of 50 minutes](https://astanait.edu.kz/ru/study-at-aitu/). These numbers are data of a calendar, never constants in code. A Saturday can carry "uses the timetable of Monday". Holidays come from a reviewed file with a source link per row, because the state can [move days off](https://old.adilet.zan.kz/rus/docs/K1500000414) and the holiday law alone is not enough: article 84 of the same Labour Code adds 7 January and the first day of Kurban Ait. Local times are stored with `Asia/Almaty`; the service refuses to start with time zone data older than 2024a, which would show times one hour off.

## Syllabus as data

A version holds learning outcomes, weeks with topics and hours, literature, the grading scheme, default assignments with rubrics, attendance rule, policies and consultation times. A run starts as a copy of it. The PDF is printed from the approved version in Kazakh, Russian and English and stored with its hash, so it cannot disagree with the weights in the system. The course title and the approved syllabus need all three languages. Other text needs one language and its code; the interface falls back to it and lists what is not translated.

A run can be published only when the weights sum to 100, every graded assignment has a component and a rubric or a quiz, every required defence has a lesson after the due date, and every deadline falls inside the calendar. This stops placeholder dates.

## Grading scheme

The scheme is a tree of components with a closed set of operators: `weighted`, `points`, `best_of` and `leaf`, plus an optional `min_percent`. There are no free formulas. Calculation uses decimals and rounds once, at the place the scheme names. The student sees the tree, the points earned so far and what is still open. The letter scale is a versioned table. [Order 595](https://old.adilet.zan.kz/rus/docs/V1800017657) sets FX at 25 to 49 and F at 0 to 24. After FX the final control may be repeated once without repeating the course. After F the student enrols again; the new enrolment points to the first one.

## Deadlines are rules

A deadline is stored as a rule and turned into a date for each student.

- `{lesson: practice, week: 7, at: start}` is the start of the practice of the student's own group in week 7.
- `{week: 8, day: fri, at: "23:59"}` is Friday of week 8, or the next teaching day when that Friday is not one.

Opening time, due time, cutoff and last defence date use the same rules. If a group has two such lessons in the week, the rule must name one with `nth`. A moved lesson moves the deadline of open work. A lesson cannot be cancelled without a replacement while an open deadline depends on it; the plan asks for another rule.

### Which value wins

There are three layers: university, course version, run. In a run a value can be set for everyone, one group or one subgroup. The values of one group or subgroup are called its overlay. An overlay may change dates, attempts, lessons and rooms; points, criteria, weights and the need for a defence are the same for the whole run. The resolver compares in this order:

1. A university lock wins over everything.
2. The nearer layer: run, then version, then university.
3. The more specific object: assignment, then component, then the whole run.
4. The more specific audience: subgroup, then group, then everyone.

The database allows one current value per layer, object, audience and key, so two values cannot tie. The plan warns about every new value that would have no effect.

A change for one student is an adjustment. It is applied after the winner and names its source: order, approved accommodation, teacher or incident. An adjustment can only give more: a later date, more attempts, more time. The cutoff and the last defence date move at least as far as the due date.

The result is one stored row per student and assignment. The page, calendar feed, bot, MCP server and late check all read it. `exam` keeps a copy with its revision and does not call `core` during an exam. The calendar feed is a private iCalendar address that the student can revoke; it holds lessons, rooms and deadlines only. Changes also go out as notices, because [Outlook can take more than 24 hours](https://support.microsoft.com/en-us/office/import-or-subscribe-to-a-calendar-in-outlook-com-or-outlook-on-the-web-cff1429c-5af6-41ec-a5b4-74f2c278e98c) to refresh a feed.

`explain` returns every candidate, the winner and each later step. Students see only their own data and public reasons.

```text
lab3 due: Tue week 9, 23:59 (Asia/Almaty)
  version, component labs    practice of week 6, start    lost: farther layer
  run, lab3, everyone        practice of week 7, start    lost: less specific audience
  run, lab3, group SE-2424   Fri week 8, 23:59            won: change set 14, course owner, web
  calendar                   Friday is a teaching day     no shift
  adjustment                 excused by order             +2 teaching days
```

## Change sets

Every edit of a course from the web, `examoryctl`, MCP or an import is a change set: draft, validation, diff, approval, apply, revert. The preview lists affected students, old and new dates, and dates that move earlier first. Approval is bound to the hash of the diff. Another edit in the same run cancels it only when it changes the effect of this one. A revert is a new change set.

The server decides the approval level from the effect of a change; the levels and the rights of each channel are in [agents-and-bots.md](agents-and-bots.md). The course owner edits the whole run, a group teacher edits only the overlay of that group. The second approver is never the author, and each course names a deputy with an end date.

A change set cannot alter a published grade. `gradebook` keeps the due date, late policy, rubric and scheme that the grade used. When a later change would give another result, the teacher receives a proposal. After a run is closed nothing recalculates it.

Example with a group overlay. The first part is `course.yaml`. It and `assignments/lab3.yaml` hold the base; `groups/SE-2424.yaml` holds only the differences. Weights and points are invented.

```yaml
grading:
  op: weighted
  components:
    - {key: labs, weight: 40, op: best_of, keep: 5}
    - {key: midterm, weight: 20, op: leaf}
    - {key: final, weight: 40, op: leaf, min_percent: 50}
--- # assignments/lab3.yaml
kind: code
component: labs
attempts: 2
due: {lesson: practice, week: 7, at: start}
points: {work: 60, defence: 40}
defence: {mode: required, lessons: [{lesson: practice, week: 8}, {lesson: practice, week: 9}]}
--- # groups/SE-2424.yaml
assignments:
  lab3: {due: {week: 8, day: fri, at: "23:59"}}
  lab4: {attempts: reset}
```

A missing key keeps the inherited value. `reset` removes the overlay. `none` means "no limit" where the key allows it. An unknown key is an error with file and line. An overlay replaces the whole `due` rule; parts of two rules are never mixed.

## News

A news item has an audience (one school, one run or one group), author, role, title, text with its language, publish time and an optional end. Its states are draft, published and withdrawn. A teacher writes for own runs and groups, an officer of the dean's office for the own school. A student sees an item only between publish time and end, and only when the audience fits. Before that time no channel returns it. News is no change set: one click publishes it, because it changes no result. The event `news.published` carries ids and times, and `notifications` decides who gets a message. Public news on the website is a separate switch that is off, see [ideas.md](ideas.md).

## Tables and constraints

Schema `academics` in the `core` database, PostgreSQL 18. Compose in #31 runs PostgreSQL 16, which lacks `WITHOUT OVERLAPS` and `uuidv7()`.

| Table | Main columns | Constraint in the database |
|---|---|---|
| `calendar`, `calendar_day` | date, kind, week, follows_weekday, holiday | one row per date; a holiday is never a teaching day |
| `course`, `course_version` | syllabus JSON, hash, approval | no change after approval, on insert and update |
| `course_run` | version, calendar, kind, revision | revision grows by one with each applied change |
| `study_group`, `enrolment`, `enrolment_group` | student, group, date range | one group per student and day; group belongs to the same run |
| `series`, `lesson`, `lesson_run`, `lesson_group`, `lesson_change` | time, room, teacher, state, sequence | lesson only on a teaching day; no overlap of a room or a teacher |
| `scheme`, `component` | parent, key, weight, operator | unique key; weights sum to 100 at approval; one approved scheme per run |
| `assignment`, `rubric_version`, `criterion` | kind, component, stage, points | points add up, see [assignments.md](assignments.md) |
| `policy_value` | layer, object, audience, key, value, revisions | one current value per place; keys only from a fixed list in code |
| `adjustment` | enrolment, assignment, kind, source, revoked_at | unique per source, so an order delivered twice counts once |
| `news` | audience, author, language, publish time, end, state | end after publish time; exactly one audience |
| `effective` | opens, due, cutoff, attempts, late policy, defence, revision | opens before due, due not after cutoff; no defence points without a defence |

Accounts, units and roles belong to module `people`, marks to `attendance`, drafts and approvals to `changes`. Modules do not read each other's tables, see [data.md](../architecture/data.md). A holiday and its lessons change in one transaction; each affected run is then recalculated by its own job, and the old date stays valid until the job is done.

## Invariants to test

1. The order of rows never changes a result. The same order or change applied twice changes nothing.
2. An overlay changes nobody outside its group. `explain` names the real winner.
3. No automatic step moves a student's date earlier. Passed deadlines and handed-in work keep their date; only an adjustment can still extend it. A transferred student keeps the later of the two dates.
4. Page, feed, bot and MCP show the same date. Replaying all change sets from the start rebuilds the same rows.
5. No key for grades, risk signals or monitoring exists in `policy_value`.

Open questions for the university: attendance threshold and weights, bell times and who may export groups and the timetable.
