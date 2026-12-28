# Overview

Read this when you join the project, need to explain Examory in two minutes, or want to know whether something is in scope.

## What Examory is

Examory is a learning management system for one university. It keeps courses, timetable, assignments, exams and grades in one place, records learning activity as events, and looks for signals that a teacher may want to check. A signal is a reason to look at one piece of work. It never changes a grade, attendance or access. Teachers and the offices of the university decide.

It is the diploma project of three students of Astana IT University. The code is public under the MIT licence, and the owner continues it after the defence.

| Problem today | Answer |
|---|---|
| A student collects deadlines, rooms and grades from three systems and from messengers | one week view, one deadline with its reason, one gradebook with an explanation |
| A certificate is carried from teacher to teacher | one request, one order, automatic correction with a history |
| Teachers compare works by hand and guess about leaked variants | signals with evidence and a stated error rate; the teacher decides |
| The same course is edited once for every group | one course, differences per group, one change for all |

What was seen in the present systems: [university-today.md](university-today.md).

## What exists

State on 28 December 2026; the current state is in [NOW.md](../state/NOW.md).

| State | Parts |
|---|---|
| On main | formal documents, conference paper, behaviour simulator, ML studies, a Compose file with databases and Kafka. No service and no web client |
| In open pull requests | sign-in, quizzes, risk review, grades for quiz attempts, courses, assignments with files, inbox, browser events, web screens for sign-in, quiz and review, analytics prototype, detectors, see [pull-requests.md](../state/pull-requests.md) |
| Planned | everything else that this folder describes |

## Users and roles

A person can hold several roles, each for a place (school, course run, group) and a period (planned; pull request #31 allows one role and one group per account). The full table of rights is in [access.md](../security/access.md).

| Role | Uses Examory to | In version 1.1 of the specification |
|---|---|---|
| Student | see the week, hand in work, take quizzes, choose a defence day, ask for an excuse, read and question own results | yes |
| Teacher | plan the course, mark attendance, run defences and exams, grade, decide about signals. The course lead edits the whole run, other teachers their groups | yes, without the course lead |
| Teaching assistant | mark attendance and enter draft points for the assigned group; examine a defence if appointed. Never publishes a grade | new |
| Programme head | approve a syllabus and later changes of weights, formulas and the attendance threshold | new |
| Dean's office | check certificates, decide about an excuse, issue the order, confirm admission of the own school | new |
| Registrar | keep calendar, holidays, timetable, groups, enrolment, exam lists and retakes | new |
| Administrator | run the system, accounts and settings. Has no right to grades, signals, evidence or certificates | yes |
| Visitor | read public pages and find a room on the map, without an account | new |

Detectors and other services are accounts of programs. They can suggest and never decide.

## A course from start to end

```mermaid
flowchart LR
  S[Syllabus] --> R[Course run]
  C[Calendar] --> R
  R --> L[Lessons]
  R --> A[Assignment]
  A --> H[Hand-in]
  H --> D[Defence]
  L --> D
  D --> G[Grades]
  E[Exam] --> G
  G --> F[Final result]
  X[Excuse order] --> L
  X --> D
```

1. The teacher writes the syllabus as data, and the programme head approves it. A course run copies weeks, weights, assignments and criteria.
2. The registrar's calendar and timetable turn rules such as "practice of week 7" into dates for each group.
3. The student hands in work and, if the assignment asks for it, defends it on a chosen day. A draw gives the order.
4. The teacher enters points by criterion. Tests, quizzes and models only propose.
5. An order of the dean's office corrects attendance and dates and opens a new choice of the defence day.
6. The attendance percentage and the points prepare the admission list. A person confirms it.

## Scope

The formal scope is `docs/01_proposal/proposal.md`, section 6, and the technical specification 1.1. On 28 December 2026 the owner extended the target and dropped the limit of one server ([ADR-001](../architecture/decisions/ADR-001-no-server-limit.md)). The supervisor agrees with the extension, as the owner reported on that day. The formal documents follow in T-003; until then version 1.1 decides the acceptance of the diploma.

| Area | Formal scope, FR-1 to FR-58 | Extended scope, from FR-59 |
|---|---|---|
| Courses | modules, materials, groups | syllabus versions, calendar, timetable, week list, differences per group, change sets, news |
| Assignments | instructions, deadline, files, attempts, rubric | more types, points for work and defence, late policy, teams, drafts |
| Attendance | none | marks, percentage, excuse, order, admission |
| Defence | none; the project plan names it as a risk to the scope | days, draw, live queue, choosing again, office hours |
| Quizzes and exams | variants, timer, proctoring with consent | more question types, pools, work without a network, corrections, supervised exams |
| Code | files with code | editor in the browser, hidden tests, safe runner |
| Files | PDF, TXT, ZIP up to 20 MB | Office and pictures, viewer, comments, text recognition |
| Grades | grade with history, export | ledger, passkey, second person, scheme, appeals, retakes |
| Integrity and ML | signals and teacher review | stated error rate, abstaining, release step, tutor, proposals with quotes |
| Channels | notices in the application | public API, command line tool, two MCP servers, Telegram, push, e-mail |
| Public | none | public site, documentation, campus map |
| Operation | one server with Docker Compose | several servers, tested recovery, the same images on a laptop |

Outside both: decisions about misconduct made by the system, several universities in one installation, billing, native mobile applications, recognition of faces for identity, and reading the present university systems without an agreement.

## Rules that shape everything

- `gradebook` is the only writer of grades. It takes them only from an authorised person in the web client, with a passkey.
- Detectors state how often they are wrong or stay silent.
- Agents and the command line tool prepare changes. A person approves the exact difference.
- The teacher sees that a lesson is excused by order, with number and history. The medical reason stays with the dean's office.
- Nobody can hand out a number in the defence queue.

The complete list is in [invariants.md](../security/invariants.md).

## What is where

| Question | Page |
|---|---|
| What exactly must it do, and how is it accepted? | [specification.md](specification.md) and one page per module in `requirements/` |
| How does a part of the product work? | the design pages of this folder, for example [academic-model.md](academic-model.md), [defence-queue.md](defence-queue.md), [exams.md](exams.md) |
| How is the system built, and why? | [architecture/overview.md](../architecture/overview.md), [decisions](../architecture/decisions/README.md) |
| How are grades, exams and people protected? | [grade-ledger.md](../security/grade-ledger.md), [exam-integrity.md](../security/exam-integrity.md), [privacy.md](../security/privacy.md) |
| What is measured in ML so far? | [results-today.md](../ml/results-today.md) |
| What could come later? | [ideas.md](ideas.md) |
| Who does what now? | [board](../../tasks/BOARD.md) |

All pages: [documentation map](../README.md).

## Team

| Person | Area |
|---|---|
| Aitbek, lead | architecture, event contract, Go core, infrastructure, security, CI |
| Syrym | requirements, web client, UX, analytics, campus map |
| Yerdaulet | ML, integrity services, supporting Go services |
