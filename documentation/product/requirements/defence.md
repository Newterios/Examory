# Requirements: defence and queue

Read this when you build or test defence days, sign-up, the draw, the live queue, office hours or the result of a defence.

Status: every requirement on this page is planned; nothing exists on main or in an open pull request. The rules come from the team lead's own queue product. Design: [defence-queue.md](../defence-queue.md). Reason: [ADR-016](../../architecture/decisions/ADR-016-fair-defence-draw.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

`defence` is a module of `core`. It decides when and in what order students defend. Points belong to `gradebook`.

## Preparation

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-163 | must | teacher | `defence` shall let the teacher choose the lessons that accept defences, the places and minutes per defence, the opening of sign-up, the draw time and the last defence date. | The settings can differ for two groups of one run; the default draw is at 21:00 on the day before the first session. |
| FR-164 | must | teacher | `defence` shall compare places and minutes with the lesson length and the number of students before publication. | 25 students at 8 minutes in one 50 minute lesson give a warning with the missing time. |
| FR-165 | must | student | `defence` shall offer sign-up only for an assignment whose defence is optional or required. | An assignment with the mode "none" shows no sign-up, and a direct request is refused. |
| FR-166 | should | teacher | `defence` shall let the course lead hand a session to a substitute examiner. | The substitute can run this session and no other. |

## Sign-up and draw

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-167 | must | student | `defence` shall let a student rank the days that suit from publication until sign-up closes. | The student changes and withdraws the list several times; only the last version takes part. |
| FR-168 | must | system | The time of sign-up before the draw shall have no effect on the order. | The same entries with permuted times give the same result. |
| FR-169 | must | system | `defence` shall set the order from a seed whose hash was published before sign-up, a hash of the entry list and a public random value that appears after closing. | A changed entry, seed or random value makes the verification fail. |
| FR-170 | must | student | `defence` shall give every entrant a receipt with the hash of the entry list before the draw and a page that repeats the calculation. | An independent script reproduces the order from the public record, which holds pseudonyms only. |
| FR-171 | must | system | `defence` shall have no route, role or tool that assigns a number to a person. | A test calls every route as teacher, administrator, agent and bot; no call changes a number. |
| FR-172 | must | student | `defence` shall fill a freed place from the waiting list in draw order and offer first come, first served only when nobody waits. | A place freed after the draw goes to the first waiting entry, also when another student requests it earlier. |
| FR-173 | should | student | `defence` shall keep an entry with a lower choice on the waiting list of its higher choices. | A freed place on the first choice moves the entry there unless the student turned this off. |
| FR-174 | must | system | `defence` shall allow one open entry per student and assignment and one entry per number. | 200 parallel requests for 25 places give 25 different numbers and 175 waiting entries. |
| FR-175 | must | student | `defence` shall let a student give a place back until the guard time before the session. | The place goes to the waiting list; after the guard time the request is refused with the reason. |
| FR-176 | should | student | `defence` shall swap two places after both students agree. | One consent changes nothing; a person who was moved to the end cannot get an earlier number. |
| FR-177 | should | student | `defence` shall accept an entry for a team in which each member confirms their participation. | An unconfirmed member is not counted; an excused member gets a separate right while the others defend as planned. |
| FR-178 | must | teacher | `defence` shall mark a round as "no draw" when no random value is available two hours before the lesson. | The teacher can call students in person, and the journal shows this. |

## Live defence

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-179 | must | teacher | `defence` shall let the examiner start the session, call the next number, mark a student absent, move a student to the end once and finish a defence. | Every action is in the journal with time and person. |
| FR-180 | must | student | `web` shall show the student their number, the number of people ahead and the expected time as a range. | The page follows a change within 1 second at p95 (target), and the student gets a notice when next. |
| FR-181 | should | teacher | `web` shall offer a view for the classroom screen with numbers and without names. | It can be read from 8 metres at 1080p (target). |
| FR-182 | must | system | `defence` shall fix the last version handed in before the start as the defended work. | An upload after the start is refused for this attempt. |
| FR-183 | must | teacher | `defence` shall store for each student one outcome: defended, redo, not defended, absent or excused. | The record has examiner, times and work version, and the schema refuses a field for points. |
| FR-184 | must | teacher | `web` shall open the grading form with the work and the defence criteria directly from the session. | Points are saved only through `gradebook`; the result event alone changes no grade. |
| FR-185 | must | teacher | `gradebook` shall keep the total of a work open while a required defence is missing. | The form warns the teacher; the total closes only when the student defends or the teacher records "not defended". |
| FR-186 | must | teacher | `defence` shall offer a printable list for a room without a network. | Outcomes entered afterwards carry the mark "entered later". |

## Choosing again

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-187 | must | student | `defence` shall give a student a new choice of the defence day after an excuse by order, a moved or cancelled lesson or a recorded decision of the teacher. | The right works after the deadline of the work, and the student sees until when. |
| FR-188 | must | student | `defence` shall offer make-up places first to students with such a right. | Unused make-up places join the normal places 12 hours before the lesson. |
| FR-189 | must | system | `defence` shall keep a right open until a place has been offered. | Students with a right and without a place are listed for the teacher and the dean's office. |
| FR-190 | must | student | `defence` shall accept a new entry after the outcome "redo" up to the number of repeats set by the teacher. | The next entry has the next attempt number; one more than allowed is refused. |

## Office hours

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-191 | should | teacher, dean's office | `defence` shall let staff publish bookable times for consultations and receptions. | A booking appears in both calendars, and a cancelled time tells the people who booked it. |
| FR-192 | could | teacher | `defence` shall let the teacher publish the questions asked in a session after it ends. | The list has no names. |

## Boundaries

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-193 | must | system | `defence` shall never receive a risk signal. | A subscription to the risk topic is refused by the broker, and no field of the API holds a risk value. |
| FR-194 | must | student | `defence` shall show the board only to the examiner and to members of the groups of the session. | An outsider gets "not found", and a released place shows no reason. |

## Changes to the present specification

The present specification has no defence, although assignments are defended at the university today. This page adds the module. FR-10 changes in one point: an accepted right lets a student defend after the deadline of the work without a late mark.

Acceptance scenario: AC-16 in [specification.md](../specification.md).
