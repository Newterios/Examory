# ADR-018: Jobs and long processes

Read this when you need a timer, a retry, a background job or a process that waits for a person.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. The open pull requests have an outbox relay and Kafka consumers, and no job queue.

## Context

Some work happens later: scan a file, draw a queue, send a reminder, close an attempt. Some processes last days and wait for people: an excuse waits for the dean's office, then changes attendance, then opens a new defence day. Work must not be lost when a program stops between two steps.

## Decision

- Jobs inside one service use River, a queue in the PostgreSQL database of that service. The job is stored in the same transaction as the data.
- Steps between services are events (ADR-008). Each service keeps its own state and can repeat a step safely.
- A process that waits for people is a state machine in the owning service, for example the excuse in `absence`. Its state is a visible row with a due date.
- Every deadline is also checked with the database clock when a request arrives. A late job then causes no wrong decision.
- Code runs on remote judges use leases in the database of `coderun`. River starts only short steps there.
- Temporal is not introduced now.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Temporal now | Strong for long processes. It is one more platform with its own database, and we count two such processes today: the excuse, and requests to export or delete personal data |
| Temporal for exam timers | Adds a dependency to the exam path |
| Kafka for delays and retries | It carries facts; it is no scheduler |
| Cron with status columns | Hidden state and no retry per item |
| Redis queues | Jobs could be lost, and they would not share the transaction with the data |

## Consequences

- One queue library in Go for files, notifications, draws and reminders.
- River delivers [at least once](https://riverqueue.com/docs/reliable-workers), so each job must accept a repeat.
- River uses the notify function of PostgreSQL when it stores a job. This can slow down commits under load; polling is the alternative setting.
- No single screen shows a process across services. The trace and the visible status of the request must be enough (ADR-023).
- Reversal of a finished process, such as a withdrawn excuse, has to be designed by hand in each service.
- Python services do not use River. They work from events.

## When to revisit

Introduce Temporal when a third process appears that waits for people across services, or when lost or stuck excuses show that the event chain is not enough.

Related: [excused-absence.md](../../product/excused-absence.md), [events-and-apis.md](../events-and-apis.md).
