# Requirements: attendance and excused absence

Read this when you build or test attendance marks, the attendance percentage, an excuse request, the decision of the dean's office or the effects of an order.

Status: every requirement on this page is planned; nothing exists on main or in an open pull request. Design: [excused-absence.md](../excused-absence.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

`attendance` is a module of `core`. `absence` is a separate service, because certificates hold medical data ([ADR-010](../../architecture/decisions/ADR-010-academic-core.md)). Only an order of the dean's office creates the state "excused by order".

## Attendance

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-127 | must | teacher, assistant | `attendance` shall let the teacher mark a whole group as present and then set single students to late or absent. | 30 students are saved in one action; an assistant of another group is refused. |
| FR-128 | must | system | `attendance` shall store every mark and correction as a new record with author, time and reason. | The first mark stays readable after two corrections; an update in the database is refused. |
| FR-129 | must | teacher | `attendance` shall ask for a passkey check for a correction later than 48 hours after the mark and tell the student about it. | A correction after 49 hours without the check is refused. |
| FR-130 | must | system | `attendance` shall refuse the state "excused" from a teacher, assistant, agent, bot or import. | Each channel is tried with this value and gets a refusal. |
| FR-131 | must | system | `attendance` shall count only held lessons of the groups to which the student belonged on the date of the lesson. | A student who joins in week 5 has no lessons counted from weeks 1 to 4; holidays and cancelled lessons are left out. |
| FR-132 | must | registrar | `attendance` shall compute the percentage from a stored rule that sets the value of a late mark, the value of an excused lesson and the threshold. | Two different rules give the two expected percentages for the same marks; without a counted lesson the page says "no data". |
| FR-133 | must | student | `web` shall show the student's own marks, percentage, threshold, calculation and the number of lessons that can still be missed. | A new mark or order changes the page at the next load, and the numbers match a hand calculation. |
| FR-134 | should | teacher | `web` shall show a table of students by lessons with unmarked lessons highlighted by text and colour. | A held lesson without marks is listed, and the teacher gets a reminder after one day. |
| FR-135 | should | teacher | `web` shall let a teacher mark attendance without a network and send the marks later. | Marks made offline arrive once, with the time of marking and the time of sending. |
| FR-136 | could | student | `attendance` shall let a student claim presence with a short-lived code shown in the room, and the teacher confirms the list. | A claim alone changes no mark; a code from the last lesson is refused. |
| FR-137 | should | teacher | `attendance` shall record a missed practice that the student attended with another group after a teacher confirms it. | The record is separate from the first mark and counts by the rule of the university. |

## Request and decision

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-138 | must | student | `absence` shall accept a request with past or future dates, a type of reason and a document. | Before sending, the student sees the lessons, deadlines and defences that the dates cover. |
| FR-139 | must | student | `absence` shall accept a document as PDF, JPEG or PNG and store it encrypted and apart from coursework. | The file is absent from the storage, search and API of `files`. |
| FR-140 | must | student | `absence` shall show the state of a request, the next step and every message of the dean's office. | Each state (draft, submitted, in review, information needed, withdrawn, rejected, accepted, order issued, revoked) has its own text and next step. |
| FR-141 | must | student | `absence` shall let the student withdraw a request before the decision and send a new one after a rejection. | A withdrawn request leaves the queue of the officer; the history shows it. |
| FR-142 | should | dean's office | `absence` shall let an officer enter a request for a student who brings a paper document. | The student sees the request and gets the same notices. |
| FR-143 | must | dean's office | `absence` shall let an officer accept a request, reject it with a reason or ask for more information. | A rejection without a reason is refused; an answer of the student returns the request to the same queue. |
| FR-144 | must | dean's office | `absence` shall open a document for the assigned officer only after a fresh passkey check and a stated purpose, and record each opening. | An old session and another officer are refused; the record shows officer, time and purpose. |
| FR-145 | must | system | `absence` shall give the document and the reason only to the student and to the assigned officers. | Tokens of a teacher, assistant, administrator, agent, bot and analytics service all get "not found"; marker words from a test document appear in no log, event or message. |
| FR-146 | must | system | `absence` shall refuse a decision by the person whom the request concerns. | An officer who is also a student cannot decide their own request. |
| FR-147 | should | dean's office | `absence` shall tell the officer when the same certificate was already used in another request. | The notice shows no data of the other student and decides nothing. |
| FR-148 | should | student | `absence` shall let the student object to a rejection, and a different officer shall answer within three working days. | An objection without an answer appears on the overdue list on day four. |

## Order and its effects

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-149 | must | dean's office | `absence` shall issue an order with number, date, signer and the covered days, time range or lessons. | An accepted request without an order changes nothing in attendance. |
| FR-150 | should | dean's office | `absence` shall issue one order for several accepted requests. | Each student sees only their line of the order. |
| FR-151 | must | system | After an order `attendance` shall show every covered lesson as "excused by order" and keep the original mark in the history. | A mark before the order and a mark after it give the same final state; repeating the order event changes nothing. |
| FR-152 | must | teacher | `web` shall show the teacher the order number, the covered dates and the mark history without the reason. | A teacher page contains no word about health or the type of reason. |
| FR-153 | must | system | `academics` shall give the student back the teaching days lost between the opening and the deadline of an open assignment. | The new date names the order as its source and is never a covered day; two overlapping orders count each day once; work opened later does not move. |
| FR-154 | must | student | `exam` shall give the student a right to a make-up attempt when a quiz closed during the covered days. | The teacher sets the time, another variant is used, and the old window stays closed. |
| FR-155 | must | system | `defence` shall release places on covered days and give the student a new choice (FR-187). | The place is freed without an absence, and the right appears within 10 seconds at p95 (target). |
| FR-156 | must | teacher | `gradebook` shall send the teacher a correction proposal when a late loss or a missed defence was already published for a covered date. | The published grade stays the same until the teacher corrects it under FR-288. |
| FR-157 | must | system | `gradebook` shall recalculate the admission preview after an order and mark a confirmed list as changed. | Old and new values stay visible, and a person confirms the new line. |
| FR-158 | must | dean's office | `absence` shall revoke an order only by a new order that names the old one. | Marks and dates return to their values before the order; accepted submissions and finished defences stay. |
| FR-159 | must | student, teacher | `notifications` shall tell the student about every new state and the teachers of covered lessons about the order. | The messages contain no reason; the teacher gets one message per order. |
| FR-160 | must | system | `absence` shall delete the document after the period set by the university and keep the order. | After the purge date the file cannot be read, and the attendance record is unchanged. |
| FR-161 | could | student | `web` shall offer one request centre for excuses, FX exams, retakes, certificates of study and appointments. | Every request type shows its state and next step in the same list. |
| FR-162 | could | dean's office | `absence` shall check a certificate in an official state source when the university has access to one. | A failed check is shown to the officer and decides nothing by itself. |

## Changes to the present specification

| Present | Change |
|---|---|
| Section 2, roles | The dean's office gets the only right to open certificates and issue orders |
| FR-10 | Late status follows the date that includes an order (FR-153) |
| FR-18 | New notice kinds: request state and order (FR-159) |
| NFR-10, section 6.2 | Certificates get their own retention period, which the university must approve (NFR-35) |

Rules of the university that are still unknown (threshold, value of an excused lesson, who signs) are configuration, see the open questions in [specification.md](../specification.md). Acceptance scenario: AC-15 there.
