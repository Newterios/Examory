# T-060 Core module defence creates places from lessons with the tested draw rules

Owner: Aitbek. Phase: 2. Depends on: T-052, T-053, T-054. Size: L. YouTrack: LMS-110.

## Goal

A teacher chooses lessons that accept defences and gets sessions with numbered places. The tested draw rules of the lead's queue product run inside Examory with Examory ids, and a plan with too little time is stopped before students see it.

## Read

- `documentation/product/defence-queue.md`
- `documentation/architecture/decisions/ADR-016-fair-defence-draw.md`
- `documentation/product/academic-model.md`
- `LICENSE`

## Do

1. Before copying, ask the owner in the chat for the local path of the private queue product and for the yes to publish the copied files under MIT. Without both, stop after step 3 and say so.
2. Create module `defence`: `services/core/internal/defence`, own schema and role. Requirements: FR-163 to FR-166 and FR-191 in `documentation/product/requirements/defence.md`.
3. Tables: `policy` (versioned, per assignment, with an override per group), `round`, `session`, `place`, `journal` (append-only). One session is one examiner in one lesson with one order, also when students defend different assignments. Unique on (lesson, examiner). Sessions shared by two assignments belong to one round.
4. Copy the packages for the draw, places, opening, dates and teams and the randomness client into `domain/draw` and `adapters/beacon`. Copy files without git history. Leave out penalties, votes, permissions, timetable import, advertising and anything from Telegram. The first commit changes import paths only, and the copied tests pass.
5. Second commit: use Examory ids. Pseudonyms come from the 16 bytes of the UUID and a key per round. Name the algorithm `examory-defence-draw-v1`. Create new golden vectors and replace the old ones in this commit alone.
6. Allow a sign-up period from 10 minutes to 14 days. The old limits stand in two places, in code (5 to 60 seconds) and in a database CHECK (1 to 300 seconds).
7. Write the reference check in Python (`scripts/defence/verify_draw.py`), standard library where possible. Go and Python must agree.
8. Public randomness: drand quicknet, 3-second rounds. Take the full chain hash from the drand documentation and compare it with `52db9ba7...e971`. One answer with a valid signature is enough; several relays are only for availability.
9. Policy fields: lessons, places, minutes per defence, sign-up opening, draw time (default 21:00 on the day before, spread by a few minutes between courses), closing 10 minutes before the draw, make-up places, team size up to 10, last defence date after the deadline of the work, guard time, number of repeats after `redo`. An assignment with defence `none` has no policy.
10. Changes of the policy are items of a change set once T-055 is merged. Until then use plan and apply by hash. The draw time is fixed in the last 30 minutes. A change that removes places, moves dates earlier or makes a defence required never touches a round that already collects entries.
11. Create sessions from lessons with an idempotent job. A moved lesson keeps the session and its order. A cancelled lesson closes the session; what happens to entries is T-061 and T-062. A substitute teacher takes over one session by a recorded action of the course owner. Implement the defence part of `DayImpact`.
12. Capacity check: places times minutes against the lesson length, and all places before the last defence date against the group list. 25 students at 8 minutes need 200 minutes. Return the missing minutes and refuse publication until the teacher changes the plan or confirms a second lesson.
13. Office hours and receptions of the dean's office are sessions of another kind with bookable times and no draw. They have no assignment and no outcome.
14. Run a scan for names, chat ids, hosts and keys over the copied files before the first push.

## Done when

- The copied golden, property and fuzz seed tests pass in the first commit, and the new golden vectors in the second. It fails today, because the repository has no draw code.
- Go and Python give the same order for 1,000 random cases, and a changed entry, seed or random value fails in both.
- `domain/draw` imports no database, network or clock package; a test checks it.
- 25 students, 8 minutes and one lesson of 50 minutes give a refusal that names 150 missing minutes.
- Running the session job twice creates nothing new, and no session stands on a day without teaching.
- Two sessions of one examiner in one lesson are refused by the database.
- The scan finds no name, chat id, host or key in the copied files.

## Do not

- No sign-up, no draw job (T-061), no live queue (T-062), no screens (T-080, T-081).
- No reserved places with a free reason and no route that gives a number to a person.
- Do not subscribe to `ai.risk`, and do not store points.
