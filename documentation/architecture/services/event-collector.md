# event-collector: browser events of an attempt

Read this when you work on focus, tab or paste events during a quiz.

| | |
|---|---|
| Status | in open pull request #49; not on main |
| Owner | Yerdaulet |
| Code | `services/event-collector`, gateway prefix `/api/event-collector` |
| Data | no database; rate counters in Redis |

The service accepts small facts from the browser, checks that they belong to an open attempt of the caller, and sends them to Kafka. The browser is not trusted: a student can block or change these events. They are weak evidence and never a proof.

## Endpoint

| Method and path | Role | Result |
|---|---|---|
| POST `/v1/events` | student, owner of an open attempt | 202 with the event id after Kafka has confirmed it |

| Event | Field besides `attempt_id` |
|---|---|
| `client.focus_lost` | `duration_ms`, 0 to 86,400,000 |
| `client.tab_switched` | `duration_ms`, 0 to 86,400,000 |
| `client.paste` | `chars`, 0 to 10,000,000 |

Unknown fields are refused, so clipboard text cannot be sent. The body limit is 2 KiB. The server sets the time and the event id.

| Answer | Meaning |
|---|---|
| 400 | wrong fields or another exam session |
| 404 | the attempt is unknown, closed or belongs to another person |
| 429 | more than 60 events per student and minute |
| 503 | `quizzes` or Kafka did not confirm |

## Data and events

- No tables. The service asks `quizzes` for the state of the attempt on every event, with the token of the student.
- Publishes on `lms.exams`, key is the attempt id. The envelope is checked against the JSON Schema first.
- Consumes nothing.
- There is no outbox. An event can be lost or, after a network error, sent twice.

## Configuration that matters

| Variable | Meaning |
|---|---|
| `COLLECTOR_QUIZZES_URL` | internal address of `quizzes` |
| `COLLECTOR_KAFKA_BROKERS`, `COLLECTOR_JWKS_URL` | required connections |
| `COLLECTOR_REDIS_ADDR`, `COLLECTOR_REDIS_PASSWORD` | shared limits; without Redis each process counts alone |

## Known defects

- The module stops compiling after the newest #31 is merged, run `go mod tidy`.
- Every event loads the full attempt from `quizzes`. All these calls come from one address and share one limit of 600 per minute (6000 after #69), so the service cannot serve a large exam.
- The gateway route shares its limit with sign-in and token refresh.
- `course_id` is empty until #50 adds it to the attempt view. The test uses a fake answer and does not show this.
- The web client does not send these events, and no service consumes them.
- CI does not build the image.

## In the target (planned)

- The exam client sends small batches. The service checks a short token that is bound to one attempt, so `quizzes` is not called for each event.
- Only settled actions are reported. A connection gap is marked as a gap and is never a signal.
- The student sees a notice before the attempt that names the collected facts.
- The proposal keeps this telemetry in its own topic with 7 days of retention.
- The service has no route to `gradebook`.

See [exam-integrity.md](../../security/exam-integrity.md), [events-and-apis.md](../events-and-apis.md) and [privacy.md](../../security/privacy.md).
