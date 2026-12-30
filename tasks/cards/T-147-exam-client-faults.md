# T-147 Random faults hit the exam client every night

Owner: Yerdaulet. Phase: 6. Depends on: T-086. Size: M. YouTrack: LMS-193.

## Goal

A nightly suite lets a scripted student take an exam while network, tab, device and clock misbehave. A lost answer fails the build and can be repeated from a printed seed.

## Read

- `documentation/product/exams.md` (client that survives a lost connection)
- `documentation/web/architecture.md` (section Exam client)
- `documentation/architecture/decisions/ADR-021-exam-continuity.md`
- `documentation/engineering/testing.md`
- `documentation/security/exam-integrity.md` (what must never look suspicious)

## Do

1. Put the suite into the tests of `web/apps/exam`, with Playwright against the real `exam` service and its database from Compose. A mock server is not enough, because the mistakes are between both sides.
2. Scripted student: opens the exam, answers, changes, clears and flags questions, moves by mouse and by keyboard, submits. It writes a journal of what the screen showed after each step: "saved on this device", "saved on the server", "not saved", "offline since".
3. Fault generator with one seed. It chooses order, moment and length of faults: offline, slow network, answer lost after the server stored it, 429 with `Retry-After`, 500, 503, an HTML page instead of JSON, repeated batch, batches out of order, tab killed, reload, laptop sleep, second tab, change to a second browser and later return of the first one, clock moved forward and back, key request before the start, a new paper version, release of the web app during the attempt, database failover of T-131 if a cluster is present.
4. The seed also fixes answers and time. The same seed gives the same sequence. Print it on failure together with trace, journal and server log, and add the command that repeats it.
5. Check after each run: every answer that the screen called "saved on the server" is in the database with the same value; the current value is the newest one of the active writer lease; one final submission; no answer of an older device replaced a newer one; late answers are kept apart with both times and not counted.
6. Check what the student saw: no screen said "saved on the server" for an answer that the server does not have. The timer agrees with server time after sleep and clock change within one second.
7. Check what stays on the device: after the confirmed end no readable question, answer, name or key is in IndexedDB, Cache Storage or the back-forward cache. If a sign-out happens with unsent answers, they are sent or the student is asked first.
8. Reconnect storm: 30 attempts offline for 5 minutes and back in the same second. All answers arrive, the batches are spread by random delay, and the scorer raises zero new signals because buffered timing is left out.
9. Late answers: disconnect before the deadline, work on, reconnect after it. The answers are not counted, the teacher sees the last receipt before the gap, and the group decision for a confirmed outage works.
10. Pull requests run about 30 fixed sequences, including every seed that once found a bug. The nightly run does 1,000 random sequences in parallel in Chromium and a part in Firefox and WebKit.
11. When the suite finds a bug, add the seed to the fixed list, fix it in the client or open a card for the service. Do not weaken the check.
12. Remove or replace flaky waits: use events of the client and a controlled clock, no fixed sleeping.

## Done when

- 1,000 random sequences in one night end with zero lost confirmed answers, and the report gives numbers by fault type. This fails today: no such suite exists.
- A deliberately broken client that drops one answer after a reload makes the suite fail, and the printed seed fails again in five of five repeats.
- The storm test shows zero additional risk signals.
- A keyboard attempt and a mouse attempt with the same answers give the same number of answer changes.
- The pull request part finishes in at most 10 minutes (target) and blocks the merge.
- The test for data left on a shared computer passes in Chromium, Firefox and WebKit, or a skipped browser is named with a reason.

## Do not

- Do not count an answer as lost when the screen said "not saved" or "offline since". Report it separately.
- Do not use client time to decide on lateness.
- Do not retry a failed sequence until it is green.
- Do not run it against production or the staging of a running demo.
- Do not add load numbers here. They belong to T-137.
