# Defence queue

Read this when you build or change anything that decides when a student defends a work, in what order, and how the teacher records it.

Status: planned, nothing on main and nothing in an open pull request. The rules come from a queue product that the team lead already runs for student groups in a separate private repository. Examory ports the rules and the pure Go packages for the draw. Decision: [ADR-016](../architecture/decisions/ADR-016-fair-defence-draw.md). Code will live in module `defence` of the service [core](../architecture/services/planned-services.md#core).

## Who owns which fact

| Fact | Owner |
|---|---|
| Whether an assignment needs a defence (`none`, `optional`, `required`), points for work and for defence | module `academics`, see [assignments.md](assignments.md) |
| Lessons, rooms, moved and cancelled lessons | module `academics`, see [academic-model.md](academic-model.md) |
| Sign-up, order, places, course of the defence, outcome | module `defence` |
| Accepted excuse | service `absence`, see [excused-absence.md](excused-absence.md) |
| Points and grades | service `gradebook`, see [grade-ledger.md](../security/grade-ledger.md) |

The module never reads risk signals, so a signal cannot change a place in the queue. Sign-up rules are the same in the web, MCP and Telegram, see [agents-and-bots.md](agents-and-bots.md).

## Terms

| Term | Meaning |
|---|---|
| Session | the defences of one examiner in one lesson. It has one order, even when students defend different assignments |
| Round | a set of sessions the student can choose from, with one draw. Sessions shared by two assignments belong to one round |
| Entry | one student or team, one assignment, and the ranked sessions |
| Place | a number in a session |
| Rebooking right | permission to choose a new place, see below |

## Policy per assignment

The teacher sets a default for the course run and overrides single fields for a group. The change goes through a change set with a preview, from the web, the CLI or the teacher MCP server ([ADR-011](../architecture/decisions/ADR-011-change-sets.md)).

| Field | Default (design value) |
|---|---|
| Lessons, places per session, minutes per defence | set by the teacher |
| Sign-up opens | when the sessions are published |
| Draw | 21:00 on the day before the first session of the round, spread by a few minutes between courses |
| Sign-up closes | 10 minutes before the draw |
| Make-up places | a number per session, shown to everybody |
| Team size | 1, at most 10 |
| Last defence date | set by the teacher, after the deadline of the work |

Checks:

- Places and minutes are compared with the group list and the lesson length. Example: 25 students at 8 minutes need 200 minutes. If the time is too short, the teacher sees it before publishing.
- The draw time cannot change in the last 30 minutes before it.
- Once a round collects entries, a change that removes places, moves dates earlier or makes a defence required waits for the next round. An agent or the CLI can propose such a change; the teacher approves it in the web client.

## Sign-up and draw

```mermaid
flowchart LR
  A[Sessions published] --> B[Students rank days]
  B --> C[Sign-up closes, list hash published]
  C --> D[Public random value appears]
  D --> E[Draw gives the order]
  E --> F[Best free day for each entry]
  F --> G[Waiting list]
  G --> H[Free places: first come]
```

1. From publication until closing, the student ranks the days that suit. The time of signing up has no effect. The order can be changed or withdrawn freely.
2. The service publishes a hash of its secret seed before sign-up opens, and a hash of the entry list when sign-up closes. The second hash goes to each entrant as a receipt and to the [notary](../architecture/decisions/ADR-022-notary.md), which is outside the module.
3. At the draw time the service takes the first value at or after that time from drand, a public network that publishes signed random numbers at fixed intervals, checks its signature and mixes it with the seed. This gives one order for the round.
4. Entries are handled in that order. Each gets a place on its highest ranked day that still has one. Numbers in a session follow the draw order.
5. An entry without a place goes to the waiting list. An entry on a lower choice also stays on the waiting list of its higher choices and moves when a place opens there, unless the student turns this off. So adding a second choice does not reduce the chance of the first.
6. A freed place goes to the waiting list in draw order. When nobody waits, free places are first come, first served, with a limit per user. A place given back is held for a few minutes, so the student can undo it.

Nobody hands out a number, including the teacher and the operator: no route, role or tool can assign one. The teacher controls the days, the number of places and the count of make-up places, and all three are visible.

A check page shows the seed, both hashes, the public value and the result with pseudonyms, so anybody can repeat the calculation. The limit of this proof: without a receipt or a notary record, the closing time is only the server's word.

Why a draw: a 2021 study of booking systems found that collecting requests and allocating at random removes the gain that automatic bookers have under first come, first served ([American Economic Review 111:7](https://ideas.repec.org/a/aea/aecrev/v111y2021i7p2127-51.html)).

If the random value cannot be fetched, the draw waits and retries. One valid signed answer is enough, and an administrator can upload the signed value by hand, because it cannot be forged. If there is still no draw two hours before the lesson (design value), the round is marked "no draw", the teacher calls students in person, and the journal shows it. The seed alone is never used, since the operator could then choose between two results.

## States of an entry

```mermaid
stateDiagram-v2
  [*] --> requested
  requested --> placed
  requested --> waitlisted
  waitlisted --> placed
  placed --> called
  called --> defending
  called --> absent
  absent --> placed: end of queue, once
  defending --> done
  done --> [*]
```

Other exits: `withdrawn` (by the student, until a guard time before the session, set in the policy), `expired` (the waiting list ended) and `released` (excuse accepted, or lesson cancelled).

| Rule | States it covers |
|---|---|
| A number is held by one entry | placed, called, defending, done, absent |
| A student has one open claim per assignment | requested, waitlisted, placed, called, defending |

The database enforces both. An `absent` entry is closed when the session ends, so it does not block a later right. After the outcome `redo` the student makes a new entry with the next attempt number. The database clock decides every time limit. A swap needs the consent of both students. A person who was moved to the end cannot get an earlier number by swap, team or waiting list. A team member counts only after confirming the invitation.

## Live defence

| Teacher | Student |
|---|---|
| starts the session, calls the next number | sees the number, how many are ahead and a notice when next |
| marks absent, or moves to the end once per session | sees the change and its reason |
| starts and finishes the defence, chooses the outcome | sees the outcome after the teacher saves it |

- The board shows changes within 1 second at p95 (target). The live stream says only "changed", and each page then loads what its viewer may see.
- Members of the session's groups see the board. People outside get "not found". Whether classmates see names or only numbers is a question for the owner; the present product shows names.
- The defended version of the work is the last one submitted before the defence starts. The rubric version is fixed when the first defence of the assignment starts.
- A substitute examiner can take over a session if the course lead gives the examiner role for it. Without network the teacher uses a printed list and enters outcomes later, with the mark "entered later".

## Result and grade

1. The teacher finishes the defence. The module stores an outcome for each student: `defended`, `redo`, `not_defended`, `absent` or `excused`, with times, examiner and version of the work. The record has no field for points.
2. The event reaches `gradebook`, and the grading form shows "defended, not graded". Nothing is graded by the event.
3. The teacher enters points for the defence criteria in the same form. The browser sends them to `gradebook` in the teacher's own session, and publishing needs the teacher's passkey.

If a required defence is missing, the form warns the teacher. It does not set zero points. Corrections of an outcome are new records; the old one stays. The queue, bot, MCP servers and CLI hold no credential that the grade route accepts. The module does not write attendance.

## Rebooking

| Cause | What happens |
|---|---|
| Excuse accepted by order | entries inside the dates are released, `absent` becomes `excused`, the student gets a right |
| Lesson moved | the student keeps the place in the moved session and may use a right to choose another day |
| Lesson cancelled | all entries are released, each student gets a right |
| Teacher's decision | needs a reason, kept in the journal |

A right opens the make-up places and the next round, even after the deadline of the work if the order allows it. Unused make-up places join the normal places 12 hours before the lesson (design value). A right does not expire while no place has been offered; the teacher and the dean's office see students who have a right and no place. The module receives dates and a decision id, never the document or the medical reason. If the excuse is withdrawn later, an unused right ends, a finished defence stays, and the teacher is told. If points were already published for a missed defence, only a correction with a reason and a second person replaces them. If one member of a team is excused, the others defend as planned and the excused member gets a separate right.

## What is not ported

| Left out | Reason |
|---|---|
| Telegram identity, group set-up, group managers, votes, advertising | accounts, groups and roles come from Examory; the rest is outside the task |
| Penalties, behaviour flags, checks for automated browsers | the draw removes the value of speed, and a person decides about people |
| Standing places and wished numbers | they would break "nobody hands out a number" |
| 10-second collection window | replaced by sign-up until the draw |
| Student data and git history | no personal data moves; the files are copied without history |

## Open questions

- Owner: may the ported files be published under MIT, and how many times may a student defend after `redo`?
- Lawyer: does the draw fit [article 19-1 of the personal data law](https://old.adilet.zan.kz/rus/docs/Z1300000094), which limits automated processing that changes a person's rights?
- Hosting: outgoing HTTPS to the drand servers must be allowed.

Tests that must exist: 200 requests for 25 places give 25 different numbers, every pair of states, two students against every student route, a repeated draw from the public record, and an unchanged grade table after 1,000 defence events. Work items: see the [board](../../tasks/BOARD.md).
