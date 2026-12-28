# Decision records

Read this when you want to know why the target design is as it is, or before you propose something that a record already answers.

A record holds one decision: the situation, the choice, the rejected alternatives, the price and the trigger for a new look. The owner proposed all records below on 28 December 2026. The supervisor agrees with the wider scope, as the owner reported on that day: no server limit, Kubernetes and the defence queue. The documents in `docs/` still describe one server with Docker Compose until T-003 changes them, see [ADR-001](ADR-001-no-server-limit.md).

| Number | Title | Status | Date |
|---|---|---|---|
| [ADR-001](ADR-001-no-server-limit.md) | No server limit | accepted | 28 Dec 2026 |
| [ADR-002](ADR-002-modular-core.md) | Modular core | proposed | 28 Dec 2026 |
| [ADR-003](ADR-003-data-in-kazakhstan.md) | Data in Kazakhstan | proposed | 28 Dec 2026 |
| [ADR-004](ADR-004-grade-ledger.md) | Grade ledger | proposed | 28 Dec 2026 |
| [ADR-005](ADR-005-identity.md) | Identity | proposed | 28 Dec 2026 |
| [ADR-006](ADR-006-web-bff.md) | Web backend for frontend | proposed | 28 Dec 2026 |
| [ADR-007](ADR-007-authorization.md) | Authorization | proposed | 28 Dec 2026 |
| [ADR-008](ADR-008-events-and-apis.md) | Events and APIs | proposed | 28 Dec 2026 |
| [ADR-009](ADR-009-analytics-clickhouse.md) | ClickHouse for analytics | proposed | 28 Dec 2026 |
| [ADR-010](ADR-010-academic-core.md) | Academic core | proposed | 28 Dec 2026 |
| [ADR-011](ADR-011-change-sets.md) | Change sets | proposed | 28 Dec 2026 |
| [ADR-012](ADR-012-delegated-access.md) | Delegated access | proposed | 28 Dec 2026 |
| [ADR-013](ADR-013-telegram-doorbell.md) | Telegram as a doorbell | proposed | 28 Dec 2026 |
| [ADR-014](ADR-014-files.md) | Files | proposed | 28 Dec 2026 |
| [ADR-015](ADR-015-code-runner.md) | Code runner | proposed | 28 Dec 2026 |
| [ADR-016](ADR-016-fair-defence-draw.md) | Fair defence draw | accepted | 28 Dec 2026 |
| [ADR-017](ADR-017-kubernetes-gitops.md) | Kubernetes and GitOps | accepted | 28 Dec 2026 |
| [ADR-018](ADR-018-jobs-and-long-processes.md) | Jobs and long processes | proposed | 28 Dec 2026 |
| [ADR-019](ADR-019-ml-calibrated.md) | Calibrated ML | proposed | 28 Dec 2026 |
| [ADR-020](ADR-020-public-and-app-hosts.md) | Public and application hosts | proposed | 28 Dec 2026 |
| [ADR-021](ADR-021-exam-continuity.md) | Exam continuity | proposed | 28 Dec 2026 |
| [ADR-022](ADR-022-notary.md) | Notary | proposed | 28 Dec 2026 |
| [ADR-023](ADR-023-observability.md) | Observability | proposed | 28 Dec 2026 |

## Relation to the approved decisions

`docs/07_analysis/technology_comparison.md` holds the approved decisions D1 to D6. They stay in `docs/` until T-003 changes the text.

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
- Status is one of: proposed, accepted, replaced by ADR-NNN, rejected. "Accepted" needs the supervisor's answer. T-003 writes it into `docs/10_supervisor_feedback.md`.
- A changed decision gets a new record. The old one stays and names its successor. Small corrections of facts are made in place.
- A record says why. How it works is on the page linked under "Related".
- The reviewer of a pull request checks that the code follows the records it touches.
