# Requirements: quizzes, question types and exams

Read this when you build or test question types, the question bank, a quiz attempt, an exam start, work without a network or a mistake in a question.

Status: planned unless the first table says otherwise. Design: [exams.md](../exams.md) and [exam-integrity.md](../../security/exam-integrity.md). Reason: [ADR-021](../../architecture/decisions/ADR-021-exam-continuity.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

## What exists today

| Part | State |
|---|---|
| Quiz with single and multiple choice, one variant per quiz, time limit on the server, one final result | in open pull request #31 |
| Quiz screen with timer and answer saving | in open pull request #64, with known defects |
| Focus, tab and paste events of an attempt | in open pull request #49 |
| Other question types, banks, exam preparation, work without a network, corrections | planned |

`exam` is the target name of the present service `quizzes`.

## Question types

| Type | Scored by | Priority |
|---|---|---|
| Single choice, multiple choice | system | must |
| Number with tolerance, short text with accepted forms | system | must |
| Matching, ordering, gaps in a text | system | must |
| Free answer | teacher by criteria | must |
| File answer, code, SQL | see [files.md](files.md) and [code-tasks.md](code-tasks.md) | must, must, should |
| Put code lines in order, trace a program | system | should |
| Fill in a table, mark a place on a picture | system | should |
| Diagram | teacher by criteria | should |
| Formula, audio answer | formula by system, audio by teacher | could, after the diploma |

## Questions

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-253 | must | teacher | `exam` shall offer the question types of the table above through one common description of each type. | Each type passes the same tests for editing, answering, scoring, keyboard use and hidden key. |
| FR-254 | must | system | `exam` shall never send an answer key to a student before the teacher releases it. | For every type each API response to a student is compared with the key; no part of the key appears. |
| FR-255 | must | teacher | `exam` shall let the teacher choose a rule for partly correct answers. | The rule is visible to the student before the attempt and gives the expected points in a table test. |
| FR-256 | must | teacher | `exam` shall keep the result of an attempt open until the teacher has scored its free answers. | The student sees "partly checked" and no final score. |
| FR-257 | must | teacher | `exam` shall keep questions in a bank with topic, difficulty and versions. | A question used in an attempt stays readable in its old version after an edit. |
| FR-258 | must | teacher | `exam` shall choose questions for each student from pools before the start. | Every student gets the same number of points per pool, and a reload keeps the same questions. |
| FR-259 | should | teacher | `exam` shall create versions of a question with different numbers when the quiz is published. | No code of an author runs during an attempt; each version has a checked key. |
| FR-260 | should | teacher | `exam` shall keep the Kazakh, Russian and English text of a question under one key and one statistic. | Changing the language during an attempt keeps the answer. |
| FR-261 | should | teacher | `exam` shall import questions from Moodle XML, GIFT and QTI with a preview. | Every line that was not imported is listed with a reason. |
| FR-262 | must | teacher | `exam` shall let the teacher take the quiz as a student before publication. | The trial attempt appears in no statistic and no gradebook. |

## Attempt and exam

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-263 | must | student | `web` shall offer a device check and a practice attempt before an exam. | The student sees whether saving works on this device and network. |
| FR-264 | must | student | `web` shall show before the attempt which events are recorded and which behaviour is not a violation. | The list equals the events that the test client can send. |
| FR-265 | must | system | `exam` shall create the attempts and deliver the encrypted questions before the start and the key only after the start. | One second before the start no text can be read; a request for the key is refused. |
| FR-266 | must | system | `exam` shall decide start, time left and end by the server clock and give each student the full time inside the exam window. | A device clock that is 30 minutes wrong changes nothing. |
| FR-267 | must | student | `web` shall keep answers on the device while the network is gone and send them in order afterwards. | The screen shows "saved on this device", "saved on the server" or "not saved" for each answer; 1,000 fault runs lose no answer (target). |
| FR-268 | must | teacher | `exam` shall store answers that arrive after the end apart from the attempt until the teacher decides. | Such answers are neither counted nor deleted without a decision. |
| FR-269 | should | student | `exam` shall continue an attempt on another computer after a member of staff confirms it. | All answers saved on the server appear, and the first computer can no longer write. |
| FR-270 | must | teacher, dean's office | `exam` shall apply personal extra time to every quiz of the student. | The teacher sees the longer time without the reason. |
| FR-271 | must | teacher | `exam` shall let the teacher add time for all or chosen students after a failure. | The new end appears on open screens, and the reason is recorded. |
| FR-272 | should | teacher | `web` shall show for a running exam who has started, is connected and has handed in. | The view shows no risk signal and no answer. |
| FR-273 | must | system | `exam` shall continue running attempts while `core`, `gradebook` or Kafka is down. | Each of them is stopped during a load test; no answer is lost and saving stays inside its target. |
| FR-274 | must | system | The services shall close material, search, assignment text, the course tutor and agent uploads of a course for a student during the attempt. | Deadlines, own timetable, handing in on the web and defence sign-up stay open; web, MCP and a direct request behave the same. |
| FR-275 | must | teacher | `exam` shall let the teacher mark an exam as supervised, which closes the content for the whole group for at most 4 hours. | The mark also works for a paper or oral exam. |
| FR-276 | could | teacher | `exam` shall let the teacher require Safe Exam Browser for a chosen exam. | An attempt without the expected browser key is refused with instructions. |
| FR-277 | could | teacher | `exam` shall print an exam with a code on each page and read the scans. | A scanned page is attached to the right student after a person confirms doubtful cases. |

## Result and corrections

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-278 | must | teacher | `exam` shall let the teacher choose when the score, the correct answers and the comments become visible. | Each of the three can be released alone. |
| FR-279 | must | teacher | `exam` shall let the teacher withdraw a wrong question or accept a further answer after the attempts. | The preview lists the change for each student; new scores are proposals until released (FR-290). |
| FR-280 | should | teacher | `exam` shall let the teacher replace a leaked variant for students who have not started. | Nothing is replaced without the action of the teacher. |
| FR-281 | must | system | `exam` shall mark connection gaps, added time and personal extra time so that no detector counts them as suspicious. | The same answers with and without a gap give the same signal state. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-11 | Adds types, versions and pools (FR-253 to FR-258) |
| FR-12, FR-14 | Attempts are prepared before the start; late answers are kept for a decision (FR-265, FR-268) |
| FR-13 | An answer counts as changed only after it has settled. This is a new counting convention: `events.md` first gets a new version of `quiz.answered` |
| FR-15 | Three separate release steps (FR-278) |
| FR-47 to FR-58 | Unchanged. A supervised exam without cameras is a new, simpler case (FR-275) |

Acceptance scenario: AC-19 in [specification.md](../specification.md).
