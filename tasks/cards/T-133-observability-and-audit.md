# T-133 One trace leads from a click to a signal

Owner: Yerdaulet. Phase: 6. Depends on: T-030, T-049. Size: L. YouTrack: LMS-181.

## Goal

A team member can follow one submission from the browser through the exam service, outbox, Kafka and scorer to the stored signal, and sees on dashboards whether exams, events and stores are healthy. Telemetry carries no personal data. Requirements: FR-408.

## Read

- `documentation/operations/observability.md` (rules, targets, dashboards, alerts, order of building)
- `services/platform/README.md` (known limitations: no metrics, no tracing, lag not exported)
- `services/platform/outbox/relay.go`
- `services/platform/consumer/consumer.go`
- `ml/service/README.md` (scorer; metrics of #40)
- `documentation/security/privacy.md` (what may leave Kazakhstan, terms)

## Do

1. Add OpenTelemetry to `services/platform`: HTTP server middleware next to `AccessLog` in `httpx/middleware.go`, HTTP client, pgx, Kafka producer and consumer in `kafkax`. Every service gets it through the shared kit, with one switch and one exporter address.
2. Trace through the outbox: a new migration adds a nullable trace context column to `outbox`, `Enqueue` stores the current context, the relay writes it as the Kafka header `traceparent`. The event payload and the JSON Schemas stay unchanged. Old rows without the column value still go out.
3. Consumers in Go and Python (`ml/service/kafka_io.py`) continue the trace from the header. A redelivered event adds a link and does not start a false second path. The scorer waits for its peer window, so use span links for the delayed scoring step.
4. Web: instrument the Next.js server and send `traceparent` from the browser. Browser spans hold the route template only, never the full URL.
5. Metrics by the naming rule `examory_<service>_<what>_<unit>`. First: request time and errors by route template and traffic class, outbox backlog and age of the oldest unpublished row, consumer lag and last processed time per topic (NFR-11), answer save time, open attempts, rejected and dead-letter events, age of data in analytics, attempts by scorer state.
6. Labels come from short closed lists. A lint test in `services/platform` fails for a label named user, attempt, course, file or e-mail.
7. Logs: keep the redaction of `logging/logging.go` and add `trace_id`. No query strings.
8. Compose profile `obs` with one container `grafana/otel-lgtm`, pinned by digest. In the cluster: collector, Prometheus, Loki, Tempo and Grafana, all in Kazakhstan.
9. Dashboards as code: Exam now, Before the exam, Events, Stores, ML. Admins see service health, lag and last processed time per topic. Risk scores and review decisions of one person never appear in Grafana.
10. Service goals from `documentation/operations/observability.md` as rules, for example 99.95 % successful open, answer and submit requests in exam windows (target). Alerts link to a section of `documentation/operations/runbooks.md` and go through two channels, one outside Telegram.
11. Status page outside the platform: only up or down for sign-in, exams, courses and files. An outside probe signs in with a synthetic account and saves one answer each minute. Prepare it in the repository; hosting and the account need the owner's yes.
12. Add missing runbook sections, one page of steps at most for each alert.

## Done when

- An automated test on the Compose stack submits an attempt from a browser and finds one trace, or linked traces, with web, exam, outbox, Kafka, scorer and integrity-review. This fails today: there is no tracing in any branch.
- A test puts marker words into a name, e-mail, answer, question, feedback and token and finds none of them in logs, traces, metrics or labels.
- Stopping the scorer raises the lag alert, stopping Kafka raises the outbox age alert, and both clear after recovery.
- An event whose first delivery failed is processed once and its trace shows both tries.
- With telemetry storage stopped, answers are still saved and p95 of saving changes by less than 5 % (target, measured).
- Every alert in the rules file has an existing runbook anchor (checked by a script in CI).
- The status page file shows no numbers about people.

## Do not

- Do not send telemetry to a hosted service abroad.
- Do not put trace ids or debug data into event payloads.
- Do not build the protected audit export here. This is T-142.
- Do not add an alert without an action.
- Do not sample away failed requests of the exam path.
