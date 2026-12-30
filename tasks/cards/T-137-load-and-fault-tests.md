# T-137 Three thousand students start one exam from one address while parts fail

Owner: Yerdaulet. Phase: 6. Depends on: T-080, T-086, T-092, T-095, T-132, T-133, T-147. Size: L. YouTrack: LMS-194.

## Goal

One command replays an exam day with 3,000 simulated students behind one address, stops parts of the platform during it, and writes a report with measured limits. The number 3,000 is a target, not a known size of a real exam.

## Read

- `documentation/engineering/performance.md` (design load, budgets, how to measure)
- `documentation/product/exams.md` (preparation, writer lease, order of shedding)
- `documentation/operations/runbooks.md` (Exam day)
- `documentation/operations/edge.md` (limits by user)
- `sim/README.md` (simulated students and their timing)

## Do

1. Write k6 scenarios in `tests/load/` with arrival-rate executors, so a slow server does not lower the load. Researched version: k6 2.4.0.
2. Seed invented data of the size in the performance page: 20,000 students, 400 course runs, 60,000 lessons. Use a fixed seed and a script that empties the stand again.
3. Exam scenarios: sign-in 30 minutes before, preparation and download of encrypted papers, 3,000 openings in 30 s, one save per student in 20 s with a peak of 450 per second, 3,000 submissions in 10 s, all deadlines in the same second.
4. Other traffic at the same time: 1,000 uploads in 10 minutes, code runs with 200, 1,500 and 3,000 students, real code samples with SQL, HTML and shell text through the full gateway, MCP reads at 200 calls per second, bot and mail notices.
5. Defence sign-up: 10,000 entries in one hour, 1,000 in the last 10 seconds before a draw, draw messages at one moment, 5,000 open streams with a reconnect of all streams after a gateway restart.
6. Every simulated student keeps a journal of confirmed answers. At the end compare it with the exam database: number, value, order, lease. This comparison is the main result.
7. Failures during the run, one at a time and then two together: primary of exam, one broker, all of Kafka, Valkey, Keycloak, OpenFGA, OpenBao, core, web, one judge node, both MCP servers, one node drained. Add expired tokens and a signing key change.
8. Attack-like load on our own stand only: 20 wrong passwords for each of 3,000 accounts from another source before the start, and one flooding client behind the campus address. Owners must still sign in and save.
9. Overload: run at twice the design load with every traffic class. The order of refusal must be analytics and export, MCP and bot, browsing, uploads. Exam answers are never refused. Refused requests carry `Retry-After`.
10. After a simulated outage compare the risk signals with a run without it: buffered answers may not add a signal.
11. Record p50, p95, p99, errors, 429 by class, database connections, slow queries, consumer lag, pool sizes, judge slots and the first bottleneck. Repeat the run three times.
12. Fix the first bottlenecks that stay inside one service in the same pull request series, each with a before and after number. Bigger ones become new cards.
13. Write `docs/06_reports/load-and-fault-tests.md` with commit, date, hardware, data size, every target beside its measured value, and what was not run. Add the rehearsal command to the runbook. It runs the same exam at the size of the next real one.

## Done when

- `make load-exam` (new target) runs the exam scenario against a named stand and ends with an error when one confirmed answer is missing. This fails today: there are no load scripts.
- Zero confirmed answers are lost in all failure runs.
- No signed-in simulated student gets 429 on open, save or submit from the shared address at the design load.
- In the overload run exam requests keep at least 99.9 % success (target) while lower classes get 429 or 503, and the order of refusal is visible in the report.
- Stopping both MCP servers or filling them does not change the p95 of saving by more than the spread between two equal runs.
- 100 runs of 200 clients for 25 defence places with random restarts give zero double places.
- The report names measured limits for this hardware and recommends pods and judge slots per number of students.
- `make rehearsal` (new target) refuses to start against a host that is not on its allowlist.

## Do not

- Do not send load to university systems, Cloudflare, Telegram, AI providers or production with real people.
- Do not raise limits or switch a control off to pass. A missed target is reported as missed.
- Do not use real student code or real names.
- Do not enable AdmissionControl on the exam route.
- Do not rent hardware for the run without the owner's yes.
