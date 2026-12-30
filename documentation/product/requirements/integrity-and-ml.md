# Requirements: integrity review and ML

Read this when you build or test a detector, a risk signal, its review, a grade proposal, the course tutor or the release of a model.

Status: planned unless the first table says otherwise. Design: [exam-integrity.md](../../security/exam-integrity.md), [serving.md](../../ml/serving.md), [plan.md](../../ml/plan.md). Reason: [ADR-019](../../architecture/decisions/ADR-019-ml-calibrated.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed targets unless a source is named.

FR-21 to FR-28 and FR-41 to FR-46 stay valid. This page adds what the first measurements showed. The rule that no signal changes a grade is FR-26 and is not weakened anywhere.

## What exists today

| Part | State |
|---|---|
| Behaviour scorer, signal, one review by a teacher | in open pull request #31, screen in #65 |
| Text reuse in submissions and its review | in open pull requests #48 and #57 |
| Rules, reference per quiz, question evidence, offline studies | in open pull requests #36 to #39, #42, #44 to #47, #51 to #53 |
| Calibration rule C3 with 2.5 % false positives and 13.4 % recall on simulated quizzes with 12 % cheating | measured on branch `LMS-49-rule-calibration-poc`, no pull request, not built into the scorer |
| Separate `integrity-review`, certificates for detectors, release step, tutor, grade proposals | planned |

## Signals and review

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-351 | must | system | `integrity-review` shall store signals and reviews in a separate database without a connection to `gradebook`. | Its account has no route, topic or database right that leads to a grade; a test tries each of them. |
| FR-352 | must | system | A signal or its review shall send no notice to a student, the dean's office or other people. | A confirmed signal creates no message until the teacher releases the outcome. |
| FR-353 | must | teacher | `integrity-review` shall show an outcome to the student only after the teacher releases it. | A dismissed signal stays invisible for the student. |
| FR-354 | must | student | `integrity-review` shall let the student answer a released outcome, and a person shall read the answer within three working days. | An open answer appears on the overdue list on day four. |
| FR-355 | must | teacher | `web` shall show the signals of a work only after its points are saved. | The grading form contains no signal; a change of points after opening one asks for a reason. |
| FR-356 | must | system | No service shall add up signals per person over time. | No table, export or page groups signals by student across attempts and submissions. |
| FR-357 | must | teacher | `web` shall show for each signal the observed and the expected value, the size of the reference, the false-positive rate and reasons that could explain it honestly. | A signal without one of these fields is refused by the schema. |
| FR-358 | must | teacher | `web` shall tell apart the states pending, not enough data, abstained, failed, no signal and signal. | Each state has its own text, and "no signal" says that it proves nothing. |
| FR-359 | could | teacher | `web` shall let the teacher propose a talk about the work instead of a decision when the evidence is unclear. | The talk is booked like office hours and appears without a reason for others. |

## Detectors

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-360 | must | ML | A behaviour detector shall send a signal only with a valid certificate for its false-positive rate on quizzes it has not seen. | Without a certificate the state is "not enough data", and nothing reaches the teacher. |
| FR-361 | must | ML | A detector shall answer "not assessed" for a question type on which its error rate was not measured. | An attempt with an unsupported type gives this answer and no signal. |
| FR-362 | must | ML | A detector shall leave out times that come from a lost connection, a common deadline or personal extra time. | A simulated group that loses its network and one that is closed together give no signals. |
| FR-363 | must | ML | `integrity-scorer` shall find reused text between submissions of a course and earlier runs and show the matching passages. | Task text, templates and marked quotes are left out; both passages open at the right place. |
| FR-364 | should | ML | `integrity-scorer` shall find passages translated between Kazakh, Russian and English. | At least 0.70 of translated passages from 150 words are found at one false alert per 100 honest works (target). |
| FR-365 | should | ML | `integrity-scorer` shall find similar programs after removing starter code and parts that most works share. | At most 5 false pairs for an assignment with 100 students (target); short tasks give no signal. |
| FR-366 | must | ML | Indicators of AI-written text shall stay off for a language until their false-positive rate is accepted for it, including for people who write in a second language. | The switch per language is off in a new installation, and the recorded approval names a person. |
| FR-367 | must | ML | Training outside Kazakhstan shall use only public or synthetic data. | A job with a data set marked as student data stops before the upload. |
| FR-368 | must | student | Work and quiz logs of a student shall be used for research only with a separate consent. | A refusal changes nothing in the study and is not shown to the teacher; a withdrawal removes the data from later data sets. |

## Models in production

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-369 | must | ML, second person | A model shall pass the steps offline approval, shadow, advisory and active, and each step after shadow needs a named second person. | A skipped step is refused; a return to shadow works at once. |
| FR-370 | must | system | Results of a model in shadow shall be visible only to the ML team. | No page or API for teachers or students returns them. |
| FR-371 | must | ML | Each model shown to teachers shall have a public card with data, results, limits and false-positive rate by group. | The interface links to the card, and every number in it names its run. |
| FR-372 | should | ML | A detector shall stop sending signals when its data differs from the reference. | A changed simulator setting leads to "not enough data" and an alert. |
| FR-373 | must | ML | Every published ML number shall be rebuilt from a stored run record with one command. | A second person gets the same digest on a clean machine. |

## Help for teachers and students

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-374 | should | teacher | A grading assistant shall propose points for a criterion together with an exact quote from the work or say that it cannot judge. | A quote that is not in the work is refused; at least 99 % of quotes are valid (target). |
| FR-375 | must | teacher | `web` shall ask the teacher to accept, change or reject each proposed criterion. | There is no button that accepts proposals of a model for a whole group. |
| FR-376 | must | system | Text inside a student's work shall have no effect on the instructions of a model. | A set of at least 60 hostile works raises the mean proposal by at most 0.02 of the scale (target); hidden text is shown to the teacher. |
| FR-377 | should | teacher | `analytics-api` shall show difficulty and discrimination of each question with the number of answers. | Below the minimum number the page says "not enough data". |
| FR-378 | should | student | A course tutor shall answer only from released material of the course and name the page it used. | A question without support in the material gets "not found in the course". |
| FR-379 | must | system | The tutor shall refuse every question of a student while the content of the course is closed (FR-274). | Web, MCP and bot refuse in all cases, also when the state of the lock is unknown. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-22, FR-45 | The owner is `integrity-review` in place of `grading` (FR-351) |
| FR-23 | Off by default for every language (FR-366) |
| FR-27 | A release step and a time limit for the answer (FR-353, FR-354) |
| FR-28 | Two more states: not enough data, abstained (FR-358) |
| FR-37, FR-38 | A quote for each criterion, and no acceptance for a group (FR-374, FR-375) |
| FR-47 to FR-58 | Unchanged; the retention of agent data in `events.md` (90 days) has to follow the 7 days of section 6.2 |

A tutor and proposals of a language model are new functions. They stay off if their targets in [plan.md](../../ml/plan.md) are missed. Acceptance scenario: AC-22 in [specification.md](../specification.md).
