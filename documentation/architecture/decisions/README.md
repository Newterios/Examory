# Decision records

Read this when you want to know why the target design is as it is, or before you propose something that a record already answers.

A record holds one decision: the situation, the choice, the rejected alternatives, the price and the trigger for a new look. The owner proposed all records below on 28 December 2026. The supervisor agrees with the wider scope and leaves technical decisions to the team, as the owner reported on 28 and 30 December 2026 (row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md)). Accepted means that new work follows the record. It does not mean that anything is built: each record says in its line "Implementation" what exists.

| Number | Title | Status | Since |
|---|---|---|---|
| [ADR-001](ADR-001-no-server-limit.md) | No server limit | accepted | 28 Dec 2026 |
| [ADR-002](ADR-002-modular-core.md) | Modular core | accepted | 30 Dec 2026 |
| [ADR-003](ADR-003-data-in-kazakhstan.md) | Data in Kazakhstan | accepted | 30 Dec 2026 |
| [ADR-004](ADR-004-grade-ledger.md) | Grade ledger | accepted | 30 Dec 2026 |
| [ADR-005](ADR-005-identity.md) | Identity | accepted | 30 Dec 2026 |
| [ADR-006](ADR-006-web-bff.md) | Web backend for frontend | accepted | 30 Dec 2026 |
| [ADR-007](ADR-007-authorization.md) | Authorization | accepted | 30 Dec 2026 |
| [ADR-008](ADR-008-events-and-apis.md) | Events and APIs | accepted | 30 Dec 2026 |
| [ADR-009](ADR-009-analytics-clickhouse.md) | ClickHouse for analytics | accepted | 30 Dec 2026 |
| [ADR-010](ADR-010-academic-core.md) | Academic core | accepted | 30 Dec 2026 |
| [ADR-011](ADR-011-change-sets.md) | Change sets | accepted | 30 Dec 2026 |
| [ADR-012](ADR-012-delegated-access.md) | Delegated access | accepted | 30 Dec 2026 |
| [ADR-013](ADR-013-telegram-doorbell.md) | Telegram as a doorbell | accepted | 30 Dec 2026 |
| [ADR-014](ADR-014-files.md) | Files | accepted | 30 Dec 2026 |
| [ADR-015](ADR-015-code-runner.md) | Code runner | accepted | 30 Dec 2026 |
| [ADR-016](ADR-016-fair-defence-draw.md) | Fair defence draw | accepted | 28 Dec 2026 |
| [ADR-017](ADR-017-kubernetes-gitops.md) | Kubernetes and GitOps | accepted | 28 Dec 2026 |
| [ADR-018](ADR-018-jobs-and-long-processes.md) | Jobs and long processes | accepted | 30 Dec 2026 |
| [ADR-019](ADR-019-ml-calibrated.md) | Calibrated ML | accepted | 30 Dec 2026 |
| [ADR-020](ADR-020-public-and-app-hosts.md) | Public and application hosts | accepted | 30 Dec 2026 |
| [ADR-021](ADR-021-exam-continuity.md) | Exam continuity | accepted | 30 Dec 2026 |
| [ADR-022](ADR-022-notary.md) | Notary | accepted | 30 Dec 2026 |
| [ADR-023](ADR-023-observability.md) | Observability | accepted | 30 Dec 2026 |

## What must be known before the work starts

These records are accepted, and a part of each waits for something the team cannot decide. Until the answer exists, the last column holds.

| Record | Waits for | Until then |
|---|---|---|
| ADR-003, ADR-020 | written legal answer about personal traffic through a foreign proxy | only public pages go through the edge |
| ADR-003, ADR-017 | a hosting offer in Kazakhstan with three failure domains | the claim is "survives the loss of one node" |
| ADR-008 | version of `events.md` with separate topics for signals and grades, reviewed by all three members | the topics of the present contract |
| ADR-009 | test of the ClickHouse sink with a lost node | the store of #67 |
| ADR-010 | the university's rules for attendance and admission | settings without an official default |
| ADR-013 | written permission for staff to use Telegram for work | teacher functions of the bot stay off |
| ADR-014 | provider of object storage in Kazakhstan | Garage |
| ADR-015 | at least two hosts with KVM in Kazakhstan | no student code runs in production |
| ADR-022 | a witness outside the team | time stamps only, and the thesis says so |

## Relation to the approved decisions

`docs/07_analysis/technology_comparison.md` holds the decisions D1 to D6. Its section "From the first step to the target" shows for each of them what M4 uses and what follows.

| Approved | Record | What changes |
|---|---|---|
| D1 Go for core services | ADR-002 | Go stays; academic services become one image |
| D2 Kafka | ADR-008 | stays; NATS is no longer the planned fallback |
| D3 PostgreSQL, MongoDB, Redis, MinIO | ADR-009, ADR-014, ADR-017 | ClickHouse for MongoDB, Valkey for Redis, managed storage and Garage for MinIO |
| D3a Node.js for analytics | ADR-009 | stays |
| D4 REST outside, gRPC inside | ADR-008 | REST stays; Connect inside, with the same Protobuf contracts |
| D5 Python for ML | ADR-019 | stays |
| D6 Next.js | ADR-006, ADR-020 | stays; its server becomes the backend for the browser, and the public site is separate |

## Rules

- A new decision gets the next number and the sections of the present records, in 25 to 60 lines.
- Status is one of: proposed, accepted, replaced by ADR-NNN, rejected. The team accepts a technical decision. A record that changes the scope, a milestone or an approved requirement also needs the supervisor's answer in `docs/10_supervisor_feedback.md`.
- A changed decision gets a new record. The old one stays and names its successor. Small corrections of facts are made in place.
- A record says why. How it works is on the page linked under "Related".
- The reviewer of a pull request checks that the code follows the records it touches.
