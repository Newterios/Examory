# Exam integrity

Read this when you work on quizzes, exams, detectors, the review of signals, monitoring, or any text that tells a student or a teacher about possible cheating.

How an exam runs, how answers survive a lost connection and what the content lock closes is in [exams.md](../product/exams.md). This page says how we protect results without harming honest students. Rules: INV-07 to INV-10 and INV-14 to INV-17 in [invariants.md](invariants.md).

## Order of measures

Measures that prevent cheating come first, because they accuse nobody. Detection comes last.

| Measure | What it helps against | State |
|---|---|---|
| Supervised room | second device, help from outside | organised by the university |
| Different questions of the same type and points | copying from a neighbour | one variant per quiz in #31; pools planned |
| Questions encrypted until the start, keys never sent | leak before the start | keys hidden in #31; encryption planned |
| Server clock and one final submission | extra time | in #31 |
| Content lock for material, tutor, MCP and bot | help from course content and agents | planned |
| Defence of the work, with points of its own | work done by somebody else or by AI | planned, see [defence-queue.md](../product/defence-queue.md) |
| Safe Exam Browser for exams that matter, with another path for devices that cannot run it | other programs on the same computer | planned, optional per exam |
| Counts of focus loss, tab switch and paste | gives context for a review | service in #49, no sender yet |
| Behaviour and similarity signals | patterns a person would not see | #31, #48, #57 |

A determined student can get around every single measure in this table, including a modified exam browser. A passed check is therefore never stored as proof of honesty.

## From signal to decision

```mermaid
flowchart LR
  E[Events of an attempt] --> D[Detector]
  D --> A[Abstains: not enough data]
  D --> S[Signal with evidence]
  S --> T[Teacher checks]
  T --> X[Dismissed]
  T --> C[Confirmed with a reason]
  C --> R[Released to the student]
  R --> O[Student answers]
  O --> T
```

| Step | Rule | State |
|---|---|---|
| Detection | runs after the attempt; never warns or stops a student during the exam | #31 |
| Signal | names detector, version, reference size, observed and expected values, missing data, and honest reasons that could explain them | model and evidence in #31, #42; rest planned |
| Processing state | pending, not enough data, failed and "no signal" look different on the screen | stored by the scorer in #31, internal status in #40, not shown to teachers yet |
| Who sees it | the assigned teacher; not the student, dean's office, other teachers or later graders | course scope in #50 |
| Review | confirm or dismiss with a written reason, once; opening the evidence is recorded | #31, #57 |
| Release | the teacher chooses to show the outcome; a dismissed signal stays silent | planned. #54 shows every decision to the student and must change first (FR-27) |
| Answer of the student | a person reads it within three working days and can change the decision | planned |
| Consequence | a grade change is a separate signed command; a disciplinary case is decided outside Examory by the bodies of the university | grade route in #56 |
| End | signals and evidence are deleted after their storage period, see [privacy.md](privacy.md) | planned |

The confirmation of a signal has no button that lowers a grade. The grading form does not show signals. They open after the points are saved, and a later change of these points asks for a reason. Examory reports how often grades fall after a confirmed signal, so the team can see if signals influence grading in practice.

## How good the detectors are today

All figures come from simulated students. Details and limits are in [results-today.md](../ml/results-today.md).

- No detector in an open pull request keeps a false-positive rate of 5 % on a quiz it has not seen. The rules of #39 flag 25.9 % of honest attempts on 20 unseen simulated quizzes.
- The calibrated rule C3 flags 2.5 % of honest attempts and finds 13.4 % of simulated cheating. It is adopted and not built yet.
- Rare cheating makes signals weak. With 5 % cheating, a recall of 36 % and a false-positive rate of 5 %, about 73 of 100 flagged attempts are honest (calculated; recall and rate are those of the quantile rules on main).
- Small rates add up. At 5 % per quiz, an honest student with 40 quizzes gets at least one false signal with a chance of 87 % (calculated, errors assumed independent).
- In #44 a perplexity detector for AI text flagged 41 of 91 essays written by people for the TOEFL test. Such a detector stays switched off.
- Attempts that end together at a common deadline look synchronised to the scorer of #31. This must be fixed before a real group uses it.

The demo in January 2027 shows signals with the label "not calibrated". A detector reaches teachers of real courses only with a stated rate, checked on unseen quizzes and for groups of students (fast, slow, keyboard users, language of the test). An item type that the detector was not checked on gives "not assessed".

## What must never look suspicious

| Situation | Handling |
|---|---|
| Lost connection, answers sent in one batch | marked as an interruption; its times are left out |
| Outage of a room or a service | the whole period is excluded for everybody affected |
| Keyboard, screen reader, extra time | only settled answers count as changes; the teacher sees the extra time without the reason |
| Submission in the last minutes before a common deadline | peers are not compared by time |
| Use of an agent or the bot for normal course work | stored as a neutral channel, never a signal |
| Missing or refused optional monitoring | no mark for the teacher, no penalty |

## Monitoring with webcam and agent

The formal specification contains a webcam session and a Windows agent with consent (FR-47 to FR-58). No code exists except an offline face-presence baseline in draft #45. The target design does not depend on them. If the university approves a pilot, these limits hold:

- The student agrees to a versioned notice before anything is captured. Refusal means no capture and another way to take the exam. After a withdrawal capture stops within 5 seconds (NFR-8), and the attempt does not fail.
- The agent checks five things: listed remote-access, recording and cheating programs; virtual cameras; a virtual machine; a remote desktop session; a screen capture session. It reads no files, keystrokes, screenshots, browser history or network traffic, and it removes itself after the exam.
- Raw recordings are deleted 7 days after the exam (proposal in the specification, needs approval).

Not built at all: face recognition for identity, reading of emotions, a score of a person over several courses, a hidden agent. The [AI law of Kazakhstan](https://old.adilet.zan.kz/rus/docs/Z2500000230) forbids reading emotions without consent and rating people over time by behaviour, except where a law allows it. In [one study](https://www.scitepress.org/Papers/2021/103996/103996.pdf) with 30 students, automatic webcam analysis found none of the six who had been asked to cheat, and human reviewers found one.

## What we tell people

| Reader | Text |
|---|---|
| Student, before the exam | what is recorded, for what purpose, who sees it, how long it is kept, what is no violation, how to object |
| Student, after a released outcome | the teacher's decision and reason, own evidence only, a field for an answer |
| Teacher, on every signal | "A reason to look, no proof." False-positive rate, reference size, possible honest reasons |

Students are not told thresholds, and the student interface contains no hint that a signal is open. Error messages of the content lock say only "closed during a quiz or exam".

## Tests before release

- Confirm and dismiss signals: grades, attendance, access and defence places stay equal.
- Search every student answer, notice, URL and page source for marker words from evidence: nothing found.
- Simulate a network failure in a room: no rise in signals.
- Take the same attempt with mouse, keyboard and screen reader: equal feature values.
- Give two teachers 20 cases with four planted false signals and count how many they confirm (target study, at least two teachers).
- Try missing, copied and wrong keys of the exam browser on our own test installation; list what still passes as accepted risk.

## Open questions for the university

Which exams get a supervised room and the exam browser, who decides a disciplinary case, whether a dismissed signal is deleted at once, and whether anonymised quiz logs can be given for calibration.
