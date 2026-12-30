# Exams

Read this when you change quizzes, attempts, timing, the exam client, or anything that must keep working while an exam runs.

Decision: [ADR-021](../architecture/decisions/ADR-021-exam-continuity.md). Service: `exam`, which grows out of the present [quizzes](../architecture/services/quizzes.md).

## State on 28 December 2026

| Part | State |
|---|---|
| Choice questions, assignment to groups, server time limit, saved answers, one final submission | in open pull request #31 |
| Quiz screen with timer and saving | in open pull request #64; its review found timing and saving defects that must be fixed before merging |
| Saving continues when the courses service is down | in open pull request #70 |
| Login limits that do not block a class behind one address | in open pull request #69 |
| Counts of focus loss, tab switch and paste | service in open pull request #49; the web client does not send them yet |
| Exam session, question pools, extra time, preparation, offline work, content lock, incident actions | planned |
| Webcam and Windows agent from the formal specification (FR-47 to FR-58) | no code, except an offline face-presence baseline in draft pull request #45 |

## Life of an exam

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> scheduled: teacher publishes
  scheduled --> preparation
  preparation --> running: start time
  running --> closed: last deadline
  closed --> review
  review --> released: teacher publishes
  released --> [*]
```

| State | Teacher | Student |
|---|---|---|
| draft | writes questions, pools, limits, criteria; does a test run as a student | sees nothing |
| scheduled | sets time, room, groups, extra time. Content cannot change | sees date, room, rules, allowed aids; can do a practice exam and a device check |
| preparation | sees who is ready | signs in, the client downloads the encrypted paper |
| running | sees progress and interruptions, can announce, extend time, move a student to another computer | works |
| closed | sees late answers and technical problems | sees "received" with the time |
| review | grades open answers, decides about late answers, corrects a wrong question. Automatic points are suggestions; the teacher publishes them for the group in one confirmed step | waits; with a free or file answer the page says "partly checked" and shows no total |
| released | corrections follow the ledger rules | sees points and feedback |

An attempt has the states `prepared` (planned), then `in_progress`, then `submitted` or `timed_out` as in pull request #31. A finished attempt never opens again. A defence can follow an exam; its points are separate criteria, see [defence-queue.md](defence-queue.md).

## Preparation

A common start is a short peak. The design target is 3,000 students; the real number has to come from the university. Work is moved out of the first second:

1. The platform adds capacity from the exam calendar, ready 20 minutes before the start (design value), and stops releases and edge changes until the end.
2. The service creates all attempts and fixes the questions of each student before the start.
3. Clients download the paper at different moments before the start. It is encrypted for each attempt, carries a version number, and contains no answer key and no marking data.
4. The start time is the same for everybody. At that time by the server clock the client gets the key of its own attempt. A request one second early is refused, and an old paper version is replaced.
5. The student signs in early and receives a token for this attempt, valid until its end plus the grace period. Saving an answer needs only this token, the `exam` service and its database. It continues when sign-in, `core` or Kafka is down.
6. During the exam other traffic is reduced first: exports and analytics, then agents and the bot, then browsing, then uploads. Exam answers are the last to be limited.

A rehearsal with invented students of the same number runs before each exam period.

## Client that survives a lost connection

The exam client is a small static application, separate from the main web client, so a release of the web client cannot stop an exam (planned, see [web architecture](../web/architecture.md)).

```mermaid
flowchart LR
  A[Answer] --> B[Encrypted log in the browser]
  B --> C[Numbered batch]
  C --> D[exam service]
  D -->|confirmed number| B
  D --> E[Final attempt]
```

- An answer is written to the log 800 ms after the last change (proposed value), or at once when the student changes the question, submits or leaves the page. Clicks in between do not count as answer changes.
- The screen shows one of three states: saved on this device, saved on the server, not saved. The submit page lists every question by its state on the server.
- Batches can be repeated without harm. The service refuses a submission with missing numbers and says which ones are missing.
- One device and one tab write at a time. When a student continues on another computer, the server gives it the writing right after the student confirms, and in a supervised exam after a member of staff confirms too. The first one becomes read-only, and its unsent answers are kept for the teacher.
- The browser clock only draws the timer. The server decides start, deadline and order, and the timer is corrected after sleep, focus and reconnect.
- At the deadline the server closes the attempt with the answers it has. The grace period for requests on the way is 2 seconds in pull request #31.
- Answers that arrive later are stored apart with both times. They never count without a teacher's decision.
- The log key belongs to the session. The log is deleted after the server confirms the final state, so a shared computer keeps nothing readable.

Opening the paper needs a connection. After that the student can work offline until the deadline, but answers must reach the server to count on time.

If the edge provider fails, the campus uses a direct path to the same client under the same host name, so saved answers stay available ([ADR-020](../architecture/decisions/ADR-020-public-and-app-hosts.md)). Students elsewhere get more time from the teacher.

Targets for opening, saving, reconnecting and lost answers are in [performance.md](../engineering/performance.md).

## Content lock

| Who | Closed when | What closes |
|---|---|---|
| One student | from the start to the end of their own attempt | material, search, assignment text, course tutor, agent uploads of that course |
| A group | during a session that the teacher marked as supervised, at most 4 hours; also for paper and oral exams | the same |

Deadlines, own schedule, handing in work on the web and defence sign-up stay open. A quiz that is open for a week therefore does not close the course for a week. The services enforce the lock, so the web client, MCP servers, bot and CLI follow the same rule. If the lock state is out of date, agent access and the tutor close; the web stays open except for students with a known attempt. No agent tool reads questions or answers an attempt, see [agents-and-bots.md](agents-and-bots.md).

## Fairness

- Extra time is a personal rule from an accommodation or an order. It is applied to every attempt, also past the closing time of the quiz, and the teacher sees the time without the reason. The dean's office sets it for all courses, a teacher for the own course. Two rules are never added up; the larger one counts.
- Pools give each student questions of the same type and points. The choice is fixed before the start and kept with the attempt. Groups at different hours get different pools.
- An announcement or correction reaches all students in the exam and stays visible.
- A wrong question is marked void or gets a second right answer. The teacher sees the effect on every student first and then publishes new grade versions.
- After a failure of network, power or service the teacher extends time for everybody affected, with a reason. For a long failure a paper version is ready.
- Answers sent in one batch after a pause are marked as such. The behaviour analysis leaves out their timing, so a room that lost its network does not look suspicious.
- A student with an accepted excuse gets a new date, see [excused-absence.md](excused-absence.md).
- The whole exam works with a keyboard and a screen reader, in Kazakh, Russian and English.

## Limits of monitoring

What Examory can know in a browser is small. It sees answers, their times, and counts of focus loss, tab switch and paste after the student has read the notice. It does not see a second device, a person in the room or the reason for a pause. These events can also be missing for technical reasons.

- A signal is a reason to look, for a teacher. It never changes a grade, ends an attempt or limits access. A lost connection and a late answer are never a signal.
- The main protection is a supervised room, question pools, the server clock and a defence. [Safe Exam Browser](https://safeexambrowser.org) is an option for important exams, with another path for devices that cannot run it. Passing its check does not prove honesty.
- The target design does not depend on the webcam and the Windows agent of the formal specification.

The limits of a webcam pilot, what is never built, the review of signals and the tests: [exam-integrity.md](../security/exam-integrity.md). Code tasks: [live-coding.md](live-coding.md). Work items: see the [board](../../tasks/BOARD.md).
