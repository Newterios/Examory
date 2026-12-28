# Observability: signals, targets, alerts

Read this when you add a metric, a log line or an alert, or when you want to know whether Examory is healthy. Decision: ADR 023 in [decisions](../architecture/decisions/README.md). What to do after an alert: [runbooks.md](runbooks.md).

## State on 28 December 2026

| Signal | State |
|---|---|
| JSON logs with `service` and `request_id`, secret fields redacted | in open pull request #31 |
| `/healthz` and `/readyz` in each Go service, hidden from the public by the gateway | in #31 |
| Metrics and processing state of the anomaly scorer (`/metrics`, port 8081, internal) | in open pull request #40 |
| Per-topic counts of analytics, `GET /v1/analytics/status` | in open pull request #67 |
| Load report with latency from submission to signal | in open pull request #41 |
| Traces, outbox backlog, consumer lag, dashboards, alerts | planned, no code |

## How it fits together (planned)

```mermaid
flowchart LR
  S[Services, web, gateway] -->|OpenTelemetry| C[Collector]
  O[Operators: PostgreSQL, Kafka, Valkey] --> P
  C --> P[(Prometheus: metrics)]
  C --> L[(Loki: logs)]
  C --> T[(Tempo: traces)]
  P --> G[Grafana]
  L --> G
  T --> G
  P --> A[Alertmanager]
  A --> D[Person on duty]
```

- The laptop runs the same thing as one container, `grafana/otel-lgtm`, in the Compose profile `obs`.
- All stores of telemetry are in Kazakhstan. A hosted service abroad is ruled out, because identifiers can appear in telemetry.
- One status page is hosted outside the platform. It shows only up or down, no numbers about people.
- A small outside probe signs in with a synthetic account and saves one answer every minute.

## Rules for a new signal

1. A trace starts in the browser and passes HTTP, the outbox row and the Kafka header. The event payload stays unchanged.
2. Metric names: `examory_<service>_<what>_<unit>`, for example `examory_exam_answer_save_seconds`. Labels have a short closed list of values: route template, status class, traffic class. No user, attempt, course or file id as a label.
3. Logs carry ids, codes and durations. They never carry names, e-mail, answers, questions, feedback, tokens, medical data or query strings. A test puts marker words into these fields and searches the logs for them.
4. Risk scores and review decisions of one person are not operational data. They stay out of Grafana.
5. Every alert names a runbook section and one action. An alert without an action becomes a dashboard panel.
6. Retention: logs 30 days, traces 7 days, metrics 13 months (proposal). Audit records are kept elsewhere, see [privacy.md](../security/privacy.md).

## Service level objectives

A service level objective (SLO) is a promise about one path that can be measured. All values are targets. None is measured on staging yet.

| Path | Indicator | Target |
|---|---|---|
| Exam | successful open, answer and submit requests in announced exam windows | 99.95 % |
| Everything outside exams | successful requests per month | 99.9 % |
| Exam: open, save, submit | time at the gateway, lost confirmed answers | [performance.md](../engineering/performance.md) |
| Sign-in, ordinary API, files, code runs | time at the gateway, or from the action to the result | the same page |
| Outbox, consumers, risk signal | time from commit to broker, lag, time from submission to visible | the same page |
| Grade ledger | time until an entry is covered by a checkpoint | [grade-ledger.md](../security/grade-ledger.md) |
| Backup | age and result of the weekly restore | [platform.md](platform.md) |

Approved requirements in `docs/` are softer: NFR-1 asks for p95 500 ms at 100 users, NFR-11 for 99 % a month on staging. They stay the acceptance criteria of the diploma until they are changed there.

The error budget is the failure time that an objective allows. For 99.9 % it is about 43 minutes in 30 days. When half of it is used, releases other than fixes stop until the cause is known. In an exam window any lost confirmed answer is an incident, whatever the percentage says.

The only related figure so far comes from the replay in #41: submission to published signal p50 2.70 s, p95 5.84 s, p99 8.58 s, with 159 signals and one scorer on a laptop.

## Dashboards

| Dashboard | Question it answers | Main panels |
|---|---|---|
| Exam now | Can students work? | open and active attempts, saves per second, p95 and p99, errors by code, 429 by traffic class, clock difference |
| Before the exam | Are we ready? | expected students, ready pods, database replicas, last restore, last rehearsal, freeze state |
| Events | Does information flow? | outbox backlog and age, lag per consumer, rejected events, dead letters |
| Stores | Is data safe? | replication state, WAL archive age, connections, slow queries, disk |
| Files and code | Are the queues short? | files by state, oldest waiting file, sandbox errors, free judge slots |
| ML | Is scoring alive? | attempts by state (#40 has these), time to signal, share of "no assessment" |
| Edge | Who is refused and why? | cache hits, WAF blocks by rule, 429 at the edge, tunnel copies |
| Channels | Do messages arrive? | Telegram queue, failures, MCP calls by tool and refusal reason |

## Alerts

Page means that a person is called at once. Ticket means the next working day.

| Condition | Level | Runbook |
|---|---|---|
| Exam window: error budget burns 14 times too fast for 5 minutes | page | [exam day](runbooks.md#exam-day) |
| Exam pods or replicas missing 20 minutes before a start | page | [exam day](runbooks.md#exam-day) |
| Any 429 on exam answer routes | page | [exam day](runbooks.md#exam-day) |
| No writable primary for 30 s, or no synchronous standby in an exam window | page | [database](runbooks.md#database-down) |
| Oldest unpublished outbox row above 60 s, or a consumer stopped | page in an exam window, else ticket | [broker](runbooks.md#broker-down) |
| New row in rejected events or a dead-letter topic | ticket | [broker](runbooks.md#broker-down) |
| Ledger check fails, or a grade write is refused for a bot, MCP, CLI or ML identity | page | [wrong grade](runbooks.md#wrong-grade) |
| No ledger checkpoint for 5 minutes | page | [wrong grade](runbooks.md#wrong-grade) |
| WAL archive older than 10 minutes, or the weekly restore failed | page, ticket | [restore](runbooks.md#restore) |
| Secret scan finds a key, or a key is used from an unknown place | page | [leaked secret](runbooks.md#leaked-secret) |
| Outside probe fails for 2 minutes | page | [exam day](runbooks.md#exam-day) |
| Attempts stay unscored for 10 minutes | ticket | the teacher sees "not assessed", never "no risk" |
| Certificate ends in less than 14 days, disk above 80 % | ticket | [platform.md](platform.md) |

Alerts go to the team through two channels, one of them outside Telegram. The text has the service, the number and the runbook link, never data of a person. Thresholds are proposals until the first load test.

## Order of building

1. Request metrics, outbox age and consumer lag in `services/platform`, so every Go service gets them.
2. Compose profile `obs` and the dashboards "Exam now" and "Events".
3. Trace context through the outbox and Kafka.
4. SLO rules (Pyrra) and alerts, each tested once by a forced failure.
5. Cluster signals together with the operators.
