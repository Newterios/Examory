# Performance

Read this when you set a limit, write a query, add a script to a page, or prepare a load test.

All budgets here are targets. None has been measured on a running Examory system, because no complete system runs on main yet. Values marked NFR come from the technical specification (`docs/02_requirements/technical_specification.md`). The rest are design targets of 28 December 2026. When a real measurement exists, it is written next to the target with date, version and hardware.

## Load we design for

| Assumption | Value |
|---|---|
| Load named in the specification | 100 users at the same time, 20 accepted events per second, 15 minutes |
| Design load | 3,000 students in one exam, 20 to 40 questions |
| Start | 3,000 openings in 30 s, about 100 per second |
| Saving | one save per student in 20 s: 150 per second, 450 at the peak (factor 3) |
| Submit | 3,000 in 10 s, 300 per second |
| Network | the whole campus can share one address |

The design load is an assumption. The real number of students and the real peak come from the university.

## Web budgets

Real visits, 75th percentile (p75: 75 of 100 visits are at least this good), phone and desktop separately. LCP is the time until the largest element is visible, INP the delay between an action and the visible reaction, CLS a number for how much the page jumps. For comparison, Google calls a page [good](https://web.dev/articles/vitals) up to LCP 2.5 s, INP 200 ms and CLS 0.1.

| Area | LCP | INP | CLS | JavaScript, compressed |
|---|---|---|---|---|
| Public site | 1.8 s | 150 ms | 0.05 | 90 KB |
| Application | 2.0 s | 200 ms | 0.05 | 170 KB for a route |
| Exam client | usable in 1 s from the local copy | question change 50 ms | 0.05 | 110 KB without the editor |
| Code editor page | 2.0 s | 200 ms | 0.05 | 350 KB with one language |

- Public page: HTML 30 KB, CSS 25 KB, fonts before the first text 45 KB, main image 100 KB. First byte 200 ms from Kazakhstan.
- Dashboard data: 2 s at p95 (NFR-2).
- Gradebook with 500 students and 40 columns scrolls without a task longer than 50 ms.
- Measured on 28 December 2026 on a laptop: the routes in pull requests #63 to #66 transfer 142 to 158 KB of gzip JavaScript, a bare Next.js 16.5.3 page 136 KB.

## API and exam budgets

p95 means that 95 of 100 requests are at least this fast, p99 that 99 of 100 are.

| Operation | p95 | p99 | Note |
|---|---|---|---|
| Ordinary read or write | 300 ms | | NFR-1 allows 500 ms |
| Open an attempt | | 1 s | at 100 per second from one address, no false 429 |
| Save an answer, at the service | 200 ms | 500 ms | with synchronous replication |
| Save an answer, seen by the student | 500 ms | | NFR-1 |
| Write an answer to the log on the device | 50 ms | | also without a network |
| Queued answers after reconnect | 5 s | | all confirmed |
| Submit | | 2 s | no lost answer |
| Sign-in | 1 s | | at 100 per second; students sign in before the start |
| Authorization check | | 10 ms | 30 ms for checks that need the newest state |
| Ledger append | | 20 ms | in the database, 200 commands per second |
| Publish 200 grades | 500 ms | | one signature |
| Defence sign-up | 150 ms | 400 ms | at 500 per second |
| Change visible on an open page | 1 s | | 5,000 open streams; the gateway holds 10,000 |

Two results are absolute: zero lost confirmed answers in 1,000 fault runs, and zero double places in the defence queue. In an overload test exam traffic keeps at least 99.9 % success while less important traffic gets 429 or 503.

## Files, signals and code runs

| Flow | Target |
|---|---|
| Permission to upload | 150 ms at p95, 100 per second. File bytes never pass through a service |
| Receipt after the last byte | 1 s at p95 |
| Broken connection | less than one part per stream is sent again |
| Normal PDF ready to read, up to 20 MB and 50 pages | 10 s at p95; DOCX 20 s |
| First page visible | 1 s on a desktop, 2 s on a phone, p75 |
| Deadline rush | 1,000 files in 10 minutes, no lost receipt, queue empty 15 minutes later |
| Event visible in aggregates | 60 s at p95 (NFR-2) |
| Risk result visible after it is received | 10 s at p95 (NFR-3) |
| Outbox to Kafka | 1 s at p99 |
| Consumer lag after an exam | zero within 60 s |
| Test run of code, click to first output | 1.5 s for Python and JavaScript, 3 s for C++ and Go, 4 s for Java, p95 |

Signals are never in the path of an answer. When the scorer is slow or down, saving and submitting do not notice.

## What we already know

Local measurements on laptops, 2026. They show where time goes and say nothing about a server.

| Measurement | Result | Lesson |
|---|---|---|
| Submission to stored signal, one scorer (#41) | p50 2.70 s, p95 5.84 s, 159 signals | fits NFR-3 in a small run; not measured as NFR-3 defines it |
| Scoring one attempt (#31) | 0.15 s in a cohort of 100, 0.97 s in a cohort of 600 | cost grows with the cohort; keep features per attempt |
| Saving an answer while another service hangs (#70) | 10.0 s against 3 ms | no network call while a database connection is held |
| Password check with Argon2id | 17 ms on one core | 3,000 sign-ins cost about 51 CPU seconds; spread them before the start |
| Notification inbox, 300,000 rows (#54) | 107 ms | the query filtered every row; use an index per recipient |
| Analytics queries (#67) | full collection scan for three queries | check the plan before the merge |

The limits by address in #69 are lower than the design start: 100 quiz requests per second against about 300. Signed-in users are therefore counted by user, see [edge.md](../operations/edge.md).

## How to measure

1. Write the question first, for example: does opening stay under 1 s at 100 per second?
2. Use the real path through the gateway on staging, with invented data of realistic size: 20,000 students, 400 course runs, 60,000 lessons.
3. Warm up, then hold the load for 15 minutes. Use an arrival rate, so a slow server does not reduce the load.
4. Record p50, p95, p99, error rate, version, hardware and data size. An average alone is not a result.
5. Repeat with double load to see what breaks first.

| Subject | Tool | When |
|---|---|---|
| API, exam start, streams | k6 scripts in `tests/load` (planned) | before a release and before an exam period |
| One Go function | `go test -bench`, compared with `benchstat` | when the function is on a hot path |
| Where time or memory goes | `pprof`, traces from OpenTelemetry | before any optimisation |
| SQL | `EXPLAIN (ANALYZE, BUFFERS)`, `pg_stat_statements` | every new query on a growing table |
| Page size | size-limit in CI | every web pull request |
| Page speed | Lighthouse CI, then the web-vitals library with our own endpoint | pull request, then production |
| Exam client | Playwright with network faults | every night |

A budget that fails in CI blocks the merge. Raising a budget is a change with a reason in the pull request. Metrics and alerts: [observability.md](../operations/observability.md).

## Rules for Go

- Every outgoing call has a timeout shorter than the timeout of its caller.
- No HTTP, broker or object storage call inside a database transaction. Read first, call, then open a short transaction.
- Inside a transaction use only `tx`. Taking a second connection from the same pool can block the whole service.
- The pool is small and measured. Internal checks that others wait for get their own pool.
- Every list has a limit and a cursor. A list item never contains the whole object tree.
- Stream files and large answers. Do not read them into memory.
- Limit parallel work. A goroutine without an owner and an end is a leak.
- Insert many rows in one statement or batch. A loop with one insert per question costs one round trip each.
- Retry only repeatable operations, with growing random delay and a maximum.
- Measure before you add a cache. A cache needs an owner, a lifetime and a rule for removal, and it never keeps a right to grades or evidence longer than [access.md](../security/access.md) allows.

## Rules for SQL

- Look at the plan with a realistic number of rows. A small test table hides a full scan.
- Index foreign keys and the columns of the real filter and order. Use a partial index for rows in one state, such as open signals.
- Filter by rights in the query with the list of allowed courses. Filtering after the query breaks pages and wastes reads.
- Page by key: `WHERE (created_at, id) < ($1, $2)`. A large `OFFSET` reads everything before it.
- Lock as little as possible, for as short as possible. A page view takes no `FOR UPDATE`.
- Workers claim rows with `FOR UPDATE SKIP LOCKED`. A failing key must not stop the other keys.
- Set `statement_timeout` and `lock_timeout` for each service role.
- Build indexes on live tables with `CREATE INDEX CONCURRENTLY`, outside a transaction.

## Rules for web code

- The first data of a screen comes from the server. No chain of requests after the page loads.
- Editor, PDF viewer, charts and map load on the screen that needs them.
- Give images and tables a fixed size before data arrives, so nothing jumps.
- Two font weights, only the needed subsets, WOFF2 from our own host.
- One live stream per browser, shared by tabs. Reconnect after a random delay.
- Files with a hash in the name are cached for a year. Signed-in pages and API answers are never cached.
- A new dependency states its compressed size in the pull request.
