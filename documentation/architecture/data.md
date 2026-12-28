# Data

Read this when you add a table, a store or a copy of data that another part owns, or when you plan failover, backup or deletion.

## State on 28 December 2026

| Where | What |
|---|---|
| on main | a Compose file with PostgreSQL 16, MongoDB 7, Redis 7, Kafka 3.8.0 and MinIO. No tables |
| in open pull request #31 and those built on it | one PostgreSQL server with one database and one login role per service, migrations with checksums, outbox and processed-event tables |
| in no branch | replicas, backup, restore, deletion of expired data, encryption between services and stores |

There is no real student data in any store. Everything below is planned unless a line names a pull request. Versions and operators are in [platform.md](../operations/platform.md).

## Stores

| Store | Holds | Is it the truth? | Laptop |
|---|---|---|---|
| PostgreSQL 18 | all state of the domain | yes | one server, same databases and roles |
| Object storage in Kazakhstan | files, extracted text, model files | yes for bytes; PostgreSQL holds the record about them | Garage |
| Kafka | events between services | no. It is a transport with a limited memory | one broker |
| ClickHouse | events and aggregates for dashboards | no. It is filled from Kafka ([ADR-009](decisions/ADR-009-analytics-clickhouse.md)) | one node, profile `analytics` |
| Valkey | rate limits, short caches, presence | no. Losing it loses no work and signs nobody out | one node |
| OpenBao | keys, database credentials | yes for keys | generated `.env` |

MongoDB leaves the stack: only #67 uses it. Valkey replaces Redis because new Redis versions [changed the licence](https://github.com/redis/redis/blob/unstable/LICENSE.txt). In #31 Redis also holds sign-in sessions and lockouts; web sessions move to PostgreSQL and the rest to Keycloak. PostgreSQL 18 is needed for `uuidv7()` and for ranges without overlap.

## Ownership

Each fact has one writer. Others keep the id, ask over the API, or keep a copy filled by events. A copy is marked as a copy and stores the revision of its source.

| PostgreSQL cluster | Databases |
|---|---|
| core | `core`, with one schema and one role per module |
| exam, gradebook, integrity-review | one database each |
| identity | Keycloak, OpenFGA |
| support | one database and role each for `absence`, `files`, `coderun`, `telegram`, `notary`, web sessions, the scorers and the model registry |

The clusters are separate so that a fault, a restore or a stolen role in one does not touch the others. `absence` gets its own cluster before the first real certificate is stored. Its documents are encrypted, and the keys are outside PostgreSQL from the start.

| Owner | Main tables | Rules held by the database |
|---|---|---|
| core `people` | person, unit, role assignment, group, membership | several roles and groups per person, each with a validity range |
| core `academics` | calendar day, course version, run, enrolment, lesson, assignment, rubric version, grading scheme, policy value, effective policy, submission receipt | no lesson on a non-teaching day; one group per run and date; approved and published versions never change |
| core `attendance` | mark, coverage by an order | append-only; `excused` comes only from an order |
| core `defence` | policy, round, session, entry, outcome | one open claim per student and assignment; no column for points |
| core `changes` | change set, item, approval | an approval belongs to one diff hash and is used once |
| core `notifications` | notice, preference, delivery | one delivery per notice, person and channel |
| `identity` | credentials, passkeys, clients, consents | no courses, grades or groups |
| `exam` | quiz, variant, question, attempt, answer operation, late answer | `(attempt, sequence)` is unique; a finished attempt never opens again |
| `gradebook` | mandate, copy of the scheme version in use, draft, command, grade entry | append-only hash chain per run; points are integers in minor units |
| `integrity-review` | signal, review | one review per signal; no column for a grade |
| `absence` | request, document, order | an order needs an accepted request; a reviewer is never the applicant |
| `files` | upload, file, derivative, scan result, annotation | an original is never overwritten; no reference to grades or signals |
| `coderun` | problem version, draft, run, judgement | a judgement is final; no table for grades |
| `analytics-api` | ClickHouse tables with ids only | names are added when the answer is built, after the access check |
| `telegram` | chat link, encrypted | one active link per person |

Present tables are listed on the pages of the [present services](services/README.md). Column detail of the academic tables is in [academic-model.md](../product/academic-model.md), of the ledger in [grade-ledger.md](../security/grade-ledger.md).

## Consistency

- State and its event are written in one transaction through the outbox (code in #31). No request waits for Kafka.
- A transaction stays in one module or service. The few exceptions inside `core` are listed and share one transaction through an explicit interface ([ADR-002](decisions/ADR-002-modular-core.md)). No call to another service happens inside a transaction. Reviews of #50, #58 and #59 found such calls: they hold database connections while the other side is slow.
- A person reads their own write from the primary. Replicas serve lists and reports.
- A copy ignores an event with an older revision. Every owner of copied data offers a snapshot endpoint, because topics forget: a consumer started in December cannot learn about members added in September.
- The effective deadline of a student is one stored row in `academics`. `exam` copies it with its revision before the start. Other late checks run after the receipt is stored.
- A change that touches many students, such as a new holiday, commits the calendar first. Each run is then recalculated by its own job.
- A published grade keeps the inputs it used. A later event can only create a proposal for the teacher.

## Failure and recovery

Recovery targets are in [platform.md](../operations/platform.md). None has been measured, and no branch has replicas.

| Failure | What happens |
|---|---|
| One database node | a synchronous standby takes over, no confirmed write is lost |
| No standby left | exam and grade writes [may stop](https://cloudnative-pg.io/docs/1.31/replication/) until one is back. For grades this is accepted; exam answers wait on the device |
| One Kafka broker of three | writing continues with two copies |
| All of Kafka | requests keep working and events wait in the outbox. Signals, notices and dashboards are late |
| `core` | running attempts continue, courses are not available |
| Object storage | quiz answers are still stored. Uploads fail, and the teacher can extend the deadline, see [files.md](files.md) |
| ClickHouse | dashboards show the time of their last data |
| Whole site | restore from backup; a standby site in another Kazakh city comes with the first real course |

The relay and the migrator hold session locks, so they need a direct database connection. [PgBouncer transaction pooling](https://www.pgbouncer.org/features.html) does not support such locks.

## Backup

| Data | Copy | Note |
|---|---|---|
| PostgreSQL | log archive and base backups in a second store with other credentials | the log is archived [at least every 5 minutes](https://cloudnative-pg.io/docs/1.31/wal_archiving/) by default |
| Object storage | versions of final buckets and a copy in a second store | the quarantine bucket has neither |
| Keys of personal files | own store with a short history | an old database backup must not open a deleted file |
| ClickHouse | own backup | some topics are shorter than a course; recent data can be refilled from Kafka |
| Kafka, Valkey | none | owners send a new snapshot; limits start again from zero |

A backup counts after a restore. Target: an automatic restore into an empty namespace every week, with row counts and hash checks. A restore ends only when the list of deletions has been applied again. Steps: [runbooks.md](../operations/runbooks.md).

## Deletion

The periods are in [privacy.md](../security/privacy.md) and need the approval of the university. No branch deletes expired data yet.

| Store | How data ends |
|---|---|
| PostgreSQL | each owner runs a job by course end and data class, and records what it deleted. The record is applied again after a restore |
| Grade ledger | entries stay, because the chain needs them. They hold a random student reference; the link to the person is deleted. A lawyer has to confirm that this is enough |
| Object storage | the key of the file is destroyed, then the object |
| Kafka | by age only. A topic cannot delete the events of one person, so it may not keep data longer than the shortest period of its content |
| ClickHouse | by age per table, and by person on request |
| Backups | expire after 30 days |

Three topics break the Kafka rule in the present contract. `lms.exams` keeps agent signals 90 days, the specification allows 7. `lms.quizzes` and `ai.risk` keep 365 days, the specification allows 180 days after the end of the course. New values are a contract change and need the review of all three members.

An appeal can hold single records, with an owner, a reason and an end date.

## Where data may be

Personal data, backups and logs with user ids stay in Kazakhstan: [Law 94-V](https://old.adilet.zan.kz/rus/docs/Z1300000094), Article 12 on storage and Article 16 on transfer abroad ([ADR-003](decisions/ADR-003-data-in-kazakhstan.md)). Abroad may go: public pages, course material that a teacher marked as free of personal data, signed checkpoints without entries, and public or synthetic ML data. A proxy that ends TLS abroad reads the traffic, so certificates and personal files use a host without it until a lawyer has answered. More: [privacy.md](../security/privacy.md).
