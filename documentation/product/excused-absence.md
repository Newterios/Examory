# Excused absence

Read this when you work on certificates, orders, attendance, admission to the final exam, or on anything that must react when a student was ill or away for a good reason.

State on 28 December 2026: nothing of this exists on main or in an open pull request. The whole page is planned: service `absence`, module `attendance` of `core` and the reactions of other modules in phase 2, the screens in phase 3.

## The idea

The student uploads one document once. The dean's office decides and issues an order with a number. Attendance, deadlines and the defence place follow from the order, and nobody carries paper to each teacher. Attendance changes only through this recorded decision, and the teacher sees it with its history.

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> submitted: student
  submitted --> in_review: officer takes it
  submitted --> withdrawn: student
  in_review --> withdrawn: student
  in_review --> needs_info: question
  needs_info --> submitted: answer
  in_review --> rejected: with a reason
  in_review --> accepted
  accepted --> order_issued: number and date
  order_issued --> order_revoked: by a new order
```

Only `order_issued` has an effect. The student can withdraw a request before the decision, and may send a new one after a rejection. An order covers whole days, a time range or named lessons, so an appointment of two hours does not excuse a full day. It is never edited: a revocation is a new order that names the old one.

## Who does what and who sees what

| Person | Does | Sees |
|---|---|---|
| Student | files the request, answers questions, withdraws | their request, document, state, order, and the result for each lesson, deadline and defence |
| Assigned officer of the dean's office | checks the document, asks, accepts or rejects, issues or revokes the order; can enter a request for a student who brings paper | request, reason and document, after a fresh passkey check; every opening of the document is logged |
| Teacher of the course | nothing is needed; decides about points | "excused by order", order number and date, the covered lessons of their course, the original mark, moved dates, revocations |
| Registrar | confirms admission, sets the date of a missed final | order number and dates |
| Administrator | runs the system | no document, no reason |
| Student's MCP client | reads state and dates | no reason, no document; the document is uploaded in the web client only |
| Telegram, push, e-mail | say "You have an update in Examory" | nothing about the request |

The page tells the teacher that the dean's office checked the reason and that it is not shown. Nothing that affects the course is hidden. Nobody decides their own request.

What a teacher sees, with invented data:

```text
Practice, week 6      excused by order 000-EXAMPLE of 12 March
  history             absent    marked by the teacher, 9 March 10:05
                      excused   order 000-EXAMPLE, 12 March 15:20
Lab 3                 due Fri week 8, now Tue week 9 (order, +2 teaching days)
Defence of lab 2      place on the covered day released, new choice open
```

## Attendance

- A teacher marks `present`, `late` or `absent`, for a whole group in one action. `excused` is not a value that a teacher can write.
- Marks are only added. A correction is a new mark with a reason. After 48 hours (target) it also needs a passkey, and the student is told.
- An order adds a cover on top of the mark. A covered `absent`, `late` or missing mark is shown as excused; `present` stays present. The original mark stays in the history, and it does not matter whether the order or the mark came first.
- Only held lessons of the group in which the student was on that date count. Cancelled lessons, holidays and lessons before a late start do not count.
- A missed practice made up with another group is a separate record that a teacher confirms.
- MCP, CLI, bot and queue cannot write attendance. If a QR code is used later, a scan is a claim that the teacher confirms for the whole list.

The percentage is the points of the lessons divided by the counted lessons. Two settings belong to the university: the value of `late`, and whether an excused lesson counts as attended (`present`) or leaves the calculation (`not_counted`).

Example with invented numbers: 20 lessons held, 14 present, 2 late (half a point each), 4 absent. An order covers 3 of the absences.

| Moment | Calculation | Result |
|---|---|---|
| before the order | (14 + 1) / 20 | 75 % |
| after it, excused as `present` | (14 + 1 + 3) / 20 | 90 % |
| after it, excused as `not_counted` | (14 + 1) / 17 | 88.2 % |

The student sees this calculation, the threshold and how many more lessons may be missed. A lesson without marks is listed as "not marked" and stays outside the percentage until the teacher fills it in.

## What an order does

| Area | Effect |
|---|---|
| Lessons | shown as excused, percentage recalculated |
| Deadline of an open assignment | the student gets back the lost teaching days between opening and deadline: the date moves until the student has as many uncovered teaching days as the group had. It never lands on a covered day. The clock time stays |
| Work not open during the absence | no change |
| Work handed in late because of the absence, grade not published | the late loss is calculated again from the new date |
| Defence place on a covered day | released without a mark of absence, and the student gets a right to choose again, first among make-up places |
| Defence already recorded as missed | gets a new revision "excused"; the points stay open instead of missing |
| Quiz whose window closed during the absence | the right to a make-up attempt; the teacher sets the time and uses another variant. The old window is not opened again |
| Published grade, including a zero for a missed defence | not changed. The teacher receives a proposal; a correction needs a reason and a second person, see [grade-ledger.md](../security/grade-ledger.md) |
| Grades and points in general | never written by an order |

Automatic steps change lesson status, dates and places. Whether deadlines move at once or wait as a proposal for the teacher is a university setting; the design moves them at once. Two overlapping orders count each day once. Target: all effects visible within 10 seconds after the order, 95th percentile.

The right to defend again does not expire while no place was offered. If no free place exists before the last defence date, the case goes to the teacher and the dean's office. In a team the others keep their place, and the excused member gets another date. The rules of sign-up are in [defence-queue.md](defence-queue.md).

## Admission to the final exam and the final day

Admission is a list with a reason for each line: rule, value and threshold. `gradebook` prepares it from the points, the attendance percentage and the required work. The registrar or the dean's office confirms it; the calculation alone never closes the exam for anybody.

1. A new order recalculates the preview at once and marks a confirmed list as changed. A person confirms the new line. Old and new values stay visible.
2. A list cannot be confirmed while held lessons are not marked.
3. The student sees their line before confirmation and can object. The answer is due within three working days, the time limit in [article 19-1](https://old.adilet.zan.kz/rus/docs/Z1300000094) of the personal data law for objections to automated decisions.
4. A student who misses the final with an order gets a make-up final. It needs the order as its basis, the registrar sets the date, and it does not use up the FX retake.

## Hard cases

| Case | Rule |
|---|---|
| Request comes late | it is accepted, shows how late it is, and the officer decides. The time limit is set by the university |
| Order comes after the list is confirmed | the line is marked as changed and goes back to the person who confirms |
| Order comes after the run is closed | nothing recalculates; the registrar opens the case by hand |
| Order is revoked | lessons show the original marks again, unused rights end, open deadlines return to the group date. Work handed in and a defence held stay valid; the teacher is told and decides about points |
| Group date has already passed at the revocation, nothing handed in | the teacher sets the date; the system does not make the work late by itself |
| The same certificate appears twice | the officer enters number, issuer and dates; a keyed hash of them is compared, and the officer sees a notice. Nothing is rejected automatically |

## The document

The document goes to encrypted storage in Kazakhstan with a key of its own, through an upload host that is not behind Cloudflare. Only `absence` can read it. Events carry order, student and covered time, without reason and document. The file is deleted after a period that the university sets; the order stays. Before a pilot with real people the consent text at upload and the rules for medical data need a legal check, see [privacy.md](../security/privacy.md).

Students can [request a sick note online](https://www.zakon.kz/sovety/6537551-kak-poluchit-spravku-o-bolezni-v-kazakhstane-ne-vykhodya-iz-doma.html) through the state services. Checking it by an official interface is an idea for later. FX retakes, appeals and objections to admission use the same request page with a visible state (T-065 in phase 2, T-079 in phase 3). Requests for university certificates come after the diploma.

## What to test

Order before mark and mark before order give the same result. The same order delivered twice changes nothing. An absence in week 1 does not move a deadline in week 10 of work that opened later. No new deadline lies on a covered day. A teacher, administrator, bot or MCP token gets 404 for a document. Marker words from a certificate appear in no event, log or teacher answer. No test path from an order changes a published grade.

## Open questions for the university

Who signs the order and where its number comes from, the time limit for a request, the attendance threshold, the value of late and excused lessons, whether an order gives a right to a later deadline, and how long the document is kept. No official public rule was found, so the system ships without default values that look official.
