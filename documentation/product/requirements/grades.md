# Requirements: grades, admission and appeals

Read this when you build or test grade entry, publication, correction, the grading scheme, the letter scale, admission to the final exam, retakes or appeals.

Status: planned unless the first table says otherwise. Design: [grade-ledger.md](../../security/grade-ledger.md). Reasons: [ADR-004](../../architecture/decisions/ADR-004-grade-ledger.md), [ADR-022](../../architecture/decisions/ADR-022-notary.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

## What exists today

| Part | State |
|---|---|
| Grade for a quiz attempt with an append-only history | in open pull request #56 |
| Risk signals and their review in the same service and database as grades | in open pull requests #31 and #57 |
| Separate `gradebook`, passkey, second person, scheme, grades for submissions, appeals | planned |

## Who may change a grade

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-282 | must | system | `gradebook` shall be the only service that writes grades and shall accept them only from the web client, signed by an assigned teacher or, after the run is closed, under FR-289. | Every write route is called with the identity of each service, agent, bot and command line tool; all calls are refused and recorded. |
| FR-283 | must | registrar | `gradebook` shall accept a grade of an open course run only from a teacher with a valid assignment to it. | An administrator alone can neither create this assignment nor activate a passkey of a teacher. |
| FR-284 | must | system | `gradebook` shall have no connection to risk signals and refuse one as a reason for a grade. | Confirming a signal leaves the grade table unchanged; signals of a work open only after its points are saved. |
| FR-285 | must | teacher | `gradebook` shall save drafts of points while the teacher works. | A student and an agent see no draft. |
| FR-286 | must | assistant | `gradebook` shall let an assistant enter draft points for the assigned group. | An attempt to publish is refused. |
| FR-287 | must | teacher | `gradebook` shall publish grades only after a passkey check that is bound to the exact list shown. | A list changed after the check is refused; one check can publish a whole group. |
| FR-288 | must | teacher | `gradebook` shall correct a published grade only with a reason and the passkey check of a second authorised person. | Approval by the author is refused; both names, the old and the new value are stored. |
| FR-289 | must | registrar | `gradebook` shall accept a correction after the course run is closed only from the registrar and a second person. | The teacher alone and the registrar alone are both refused; no calendar change, transfer or order recalculates a closed run. |
| FR-290 | must | teacher | `gradebook` shall turn automatic scores of quizzes and code tasks into grades only through a release by the teacher. | One action releases a group after a preview; without it the student sees no grade. |
| FR-291 | should | teacher | `gradebook` shall prepare corrections for all grades that one account published in a chosen period. | After a simulated stolen account the prepared list is complete and needs the second person. |

## Record and proof

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-292 | must | system | `gradebook` shall store each publication and correction as a new entry that contains the hash of the entry before it. | An update or delete with the rights of the service is refused by the database. |
| FR-293 | must | system | A separate process `notary` shall check all entries and publish check values without personal data outside the platform. | A row changed directly in the database raises an alarm that names the course run; an entry with a false signature never reaches the student's page. |
| FR-294 | must | teacher | `notifications` shall tell a teacher about every publication under their name through a second channel. | The message has a button to report a problem and contains no grade. |
| FR-295 | must | student | `web` shall show the student every published value of their grade with date and reason of the correction. | Three corrections give four visible values. |
| FR-296 | should | student | `gradebook` shall give a receipt whose validity can be checked on a public page. | The page confirms the receipt and shows neither name nor grade. |

## Scheme and calculation

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-297 | must | teacher | `gradebook` shall calculate totals from one approved scheme per course run with weights, best results and minimum values. | A hand-made example gives the same totals to two decimals. |
| FR-298 | must | system | `gradebook` shall fix the scheme and the rubrics at the first published grade. | A later change needs a new version, a reason and a second person, and lists the effect for each student. |
| FR-299 | must | student | `web` shall explain the total with components, weights, late losses, missing work and points that can still be earned. | A student calculates the same total by hand from the page. |
| FR-300 | should | student | `web` shall show which points are needed for a chosen final result. | The calculation is not stored and changes nothing. |
| FR-301 | must | system | `gradebook` shall store points, late loss and result as separate values. | Removing the loss after an order leaves the points of the teacher unchanged. |
| FR-302 | must | system | `gradebook` shall keep missing, not checked, excused, not needed and zero as different states. | Each state has its own text and its own effect in the total. |
| FR-303 | must | system | `gradebook` shall convert a total to a letter with a versioned table. | The first table is the scale of [order 595](https://old.adilet.zan.kz/rus/docs/V1800017657), from A for 95 to 100 to F for 0 to 24. |
| FR-304 | must | teacher | `web` shall offer a table of students by criteria with keyboard entry and paste from a spreadsheet. | A paste shows a preview first; a cell changed by a colleague shows a conflict. |
| FR-305 | must | teacher, registrar | `gradebook` shall export the final sheet of a group as CSV and PDF with its check value. | Text that starts like a formula is stored as text in the CSV. |
| FR-306 | could | teacher | `web` shall hide the names of students until the points are saved. | The order of works does not reveal the names. |
| FR-307 | could | teacher | `gradebook` shall support two independent markers for one work with a rule for the difference. | Neither marker sees the points of the other before saving. |

## Admission, retake and appeal

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-308 | must | registrar, dean's office | `gradebook` shall prepare the list of students admitted to the final exam with rule, value and threshold for each refusal. | The list takes effect only after a person confirms it, and not while held lessons are unmarked. |
| FR-309 | must | student | `web` shall show the student their expected admission, what it depends on and a way to object. | A new mark, grade or order changes the preview; a person answers an objection within three working days. |
| FR-310 | must | registrar | `academics` shall allow one main exam, a make-up exam only with an order, and one retake after FX. | A second retake after FX is refused, as [order 595](https://old.adilet.zan.kz/rus/docs/V1800017657) item 42 requires. |
| FR-311 | should | registrar | `academics` shall enrol a student with F in a later run and link it to the first one. | Both results stay visible in the history. |
| FR-312 | should | student | `web` shall let a student ask about one criterion of a published grade. | The answer changes no points; a change needs FR-288. |
| FR-313 | must | student | `gradebook` shall accept an appeal against a published grade inside the period set by the university. | A late appeal is refused with the date; the first examiner cannot decide alone. |
| FR-314 | must | teacher | `gradebook` shall store the decision on an appeal with reason and people. | An accepted appeal leads to a correction by people; the rule "an appeal cannot lower a grade" can be switched on. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-17 | `grading` becomes `gradebook`; publication needs a passkey, a correction needs a second person (FR-287, FR-288) |
| FR-22, FR-25, FR-45 | Signals and reviews move to `integrity-review` (FR-284) |
| FR-20 | From "should" to must for the final sheet (FR-305) |
| FR-31, FR-34 | Missing and zero are separate states in the source itself (FR-302) |
| `grade.assigned` | Gets an optional `student_id`, first in `events.md` |

Acceptance scenario: AC-20 in [specification.md](../specification.md).
