# From the present services to the target

Read this when you plan or do a task that moves, splits or renames a service, or when you ask why something still has its old name.

Start: eleven services and a web client in open pull requests, none on main on 28 December 2026 ([list](services/README.md)). End: the structure in [overview.md](overview.md). The way there is a row of small steps. After each one the platform runs, the tests are green and the step can be shown. No step rewrites a service from zero.

## Rules for every step

1. Merge first, improve after. The open pull requests are repaired and merged in their present form. They are not rebuilt towards the target before the merge.
2. Add the new form, move the callers, remove the old form. These are three separate releases.
3. A public path keeps its area name. `/api/courses/v1` answers from `core` later, and no client changes.
4. Every fact has one writer at any moment. A move has a switch date. Two services never write the same table or fact.
5. An event that changes its topic or meaning is published in both forms for 30 days.
6. Each step has a way back that was tried on a laptop.
7. Until the first real course there is no student data. Databases can be created again from migrations, so moves are cheap now. After that date every move needs copying, a comparison of counts and hashes, and a rehearsed return.

## Order

```mermaid
flowchart LR
  S0[0 land what exists] --> S1[1 contracts]
  S1 --> S2[2 core]
  S1 --> S4[4 split grading]
  S2 --> S3[3 people, identity]
  S3 --> S5[5 ledger signatures]
  S4 --> S5
  S2 --> S6[6 new domain]
  S1 --> S7[7 exam]
  S1 --> S8[8 files]
  S1 --> S9[9 analytics, scorers]
```

The delivery platform (step 10) runs beside all steps from step 1 on, because it uses the same images. Phases of the whole plan:

| Phase | Content |
|---|---|
| 0 | land what exists: pull requests, CI, protection of main, demo |
| 1 | foundations: contracts, core, identity, authorization, ledger, delivery platform |
| 2 | academic domain: calendar, timetable, syllabus, assignments, rubric, attendance, excuse, change sets, defence |
| 3 | student and teacher experience: web, exam client, item types, code tasks, files |
| 4 | channels: CLI, MCP, Telegram, notifications |
| 5 | ML and analytics |
| 6 | edge, visibility, security tests, load, operations |
| 7 | after the diploma; the campus map comes at the very end of the diploma |

| Step | Phase | What can be shown after it |
|---|---|---|
| 0 | 0 | login, quiz, signal, review, grade on main; demo of 31 January 2027 |
| 1 | 1 | the same product; a broken event is parked and replayed; a description of every API route |
| 2 | 1 | the same product with two containers fewer |
| 3 | 1 | sign-in with a passkey; a person with two roles |
| 4 | 1 | grades and signals in two services, tested denial between them |
| 5 | 1 | a grade published with a passkey; the check by the notary follows in phase 6 |
| 6 | 2 | calendar, change set, excuse by order, defence draw |
| 7 | 3 | an exam that survives a cut network |
| 8 | 3 | a PDF submitted, checked, read and commented |
| 9 | 5 | dashboards from ClickHouse; a detector with a stated false-positive rate |
| 10 | 1 and 6 | a release from Git, a lost node without lost answers |

## Steps

### 0. Land what exists

Order and defects: [pull-requests.md](../state/pull-requests.md) and `tasks/merge-order.txt`. Three fields are corrected before their producer is merged, because a stored event cannot be repaired later: the deadline of an assignment, the student in `grade.assigned`, and the file name, which leaves the events. These are contract changes and need the review of all three members. The consumer that drops an event after ten attempts is fixed in the same step. List: [events-and-apis.md](events-and-apis.md).

### 1. Contracts and safety net

- One file describes all topics with final partitions. Automatic creation is off.
- Consumers accept unknown optional fields. A dead-letter topic and a replay tool exist.
- An OpenAPI file describes the present routes of each service, and CI refuses a breaking change.
- Each service gets its own Kafka account. The shared internal secrets are replaced by service certificates.

### 2. `courses` becomes `core`

1. Rename the service `courses` to `core`. Its code becomes module `academics` with its own schema and role. Path and internal access route stay.
2. Move `assignments` in as part of `academics`. The HTTP call to `courses` becomes a call inside the process. The service `files` stays outside.
3. Move `notifications` in as a module. It keeps reading Kafka.
4. Delete the old containers and databases.
5. Publish membership with a snapshot endpoint. `quizzes` and `grading` keep a local copy and stop asking `courses` on every request, which finishes the work of #70.

Way back: the gateway sends the area to the old container, which stays in the Compose file until the next release.

### 3. People and identity

1. Module `people` takes over groups and roles from `auth`: several per person, with dates. `auth` reads them from there and still puts one role and one group into the token.
2. Services decide by `people` data and stop reading the group from the token.
3. Keycloak starts beside `auth`. Services accept tokens of both issuers for a limited time.
4. `web` becomes the backend of the browser: one session cookie, no token in the page.
5. Accounts move to Keycloak. A test decides whether password hashes can be imported or each person sets a new password. Then `auth` is removed.
6. OpenFGA answers questions about course, group, dean's office and delegation ([ADR-007](decisions/ADR-007-authorization.md)).

### 4. `grading` becomes `gradebook` and `integrity-review`

1. Inside the present service: two packages without imports between them, two schemas, two database roles.
2. `gradebook` starts as its own service and database. The grade history of #56 is written into the ledger as its first entries, marked as imported.
3. The gateway sends the grade routes of `/api/grading/v1` to `gradebook`. The rest of the old service is now `integrity-review`.
4. `risk.reviewed` goes to `lms.reviews`, and for 30 days also to `lms.grades`.
5. Network rules and Kafka accounts close every way from signals to grades. A test calls each grade route with every kind of token and expects a refusal.

### 5. Signed grades

Publishing needs the passkey of step 3. Corrections need a reason and a second person. The notary follows in phase 6 (T-136) with its own copy and publishes checkpoints. Grades written before this step stay visible as "not signed". Proposal: no official grade of a real course is stored before this step. Details: [grade-ledger.md](../security/grade-ledger.md).

### 6. New domain

These parts have no old form, so they are only added. Order: calendar and timetable, effective policy with `explain`, change sets, rubric, attendance, service `absence`, defence. An assignment of step 2 has one fixed deadline for one group. It becomes a base value with an overlay for this group, and the old field stays readable until all clients use the effective value. `coderun` (phase 3) and the channels MCP, CLI and Telegram (phase 4) are new too. The channels need steps 3 and 6 first.

### 7. `quizzes` becomes `exam`

1. New attempt routes `v2` stand beside `v1`: prepared attempts, encrypted paper, numbered answers.
2. The exam client uses `v2`. `v1` stays until its usage is zero.
3. The attempt token replaces user tokens for saving. `event-collector` accepts it too and stops asking `quizzes` for every event.
4. A rehearsal with 3,000 invented students passes before the first real exam.

### 8. `files` grows

The signed form of #58 stays while the single PUT and multipart upload are added. States and the sandbox come next, then PDF, office files and archives, then reading for teachers and comments. The old `minio://` form of `text_ref` is accepted until the last consumer is moved.

### 9. Analytics and scorers

ClickHouse is filled from the oldest event, beside MongoDB. Both answers are compared on the same period. Then `analytics-api` reads only ClickHouse and MongoDB is removed. The scorers separate reading events from scoring, so several workers can share the load. A detector without a proven false-positive rate runs in shadow mode ([serving.md](../ml/serving.md)).

### 10. Delivery platform

A staging cluster runs the images of main from step 1 on. Real data comes only after a restore test, a load test, the access tests and the consent of the university. Details: [platform.md](../operations/platform.md).

## What does not change

The event envelope, the outbox and consumer kit, the layout `domain`, `app`, `adapters`, the rule that a signal changes nothing by itself, and the tests of the present services. A step that breaks one of these tests is wrong or needs a decision record.
