# ADR-023: Observability

Read this when you add a metric, a log line, a trace or an alert.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: partly in open pull requests. #31 has health endpoints and JSON logs with a request id; #40 adds metrics of the scorer. Tracing, outbox backlog and consumer lag are planned.

## Context

One click of a student can pass the web server, `exam`, Kafka, a scorer and `integrity-review`. When a signal does not appear, nobody can see today where it stopped. NFR-11 asks for service health, consumer lag and the last processed time per topic. During an exam the team has minutes to find a fault.

## Decision

| Need | Choice |
|---|---|
| Instrumentation in Go, Python and Node.js | OpenTelemetry |
| Metrics and alerts | Prometheus |
| Logs | Loki |
| Traces, also through Kafka | Tempo |
| Screens | Grafana |

- The trace context travels in the headers of a Kafka message, so one trace runs from the click to the signal.
- The exam path has service level objectives (SLO): share of saved answers and time to save. An alert fires on fast use of the error budget.
- Everything runs in Kazakhstan. A laptop uses one combined container.
- Telemetry holds ids and route names. It never holds answers, names, tokens, file text or grades.
- The audit trail of grades, evidence access and roles is separate. It is stored by the owning service and copied out of its reach.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Hosted monitoring service | Personal identifiers may leave Kazakhstan |
| Logs only | They do not connect steps across services |
| Mimir for metrics now | Useful only when one pair of Prometheus servers is too small |
| A full security monitoring system first | Rules and drills bring more at this size; Wazuh can be examined later |
| Collecting every trace | Too much data. Errors and slow requests are kept, the rest is sampled |

## Consequences

- Five products to run and update. They live apart from the exam nodes, and an exam continues when they are down.
- An objective needs a measured starting value. The numbers in [observability.md](../../operations/observability.md) are targets until a load test has run.
- Labels with user ids would overload Prometheus and leak data. CI checks the list of allowed labels.
- An alert without a runbook is deleted or gets one.

## When to revisit

When metrics must be kept longer than one pair of servers can hold, or after the first exam where the team could not find the cause of a fault within its target time.

Related: [observability.md](../../operations/observability.md), [runbooks.md](../../operations/runbooks.md).
