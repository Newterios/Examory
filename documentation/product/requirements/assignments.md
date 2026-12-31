# Requirements: assignments

Read this when you build or test an assignment, its types, criteria, points for a defence, late rules, drafts or a hand-in.

Status: every requirement on this page is planned. Design: [assignments.md](../assignments.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

## What exists today

| Part | State |
|---|---|
| Publish an assignment for one course and group; hand in 1 to 4 files; attempt limit; late mark; receipt | in open pull request #59 |
| Similar text found in submissions of a course | in open pull request #48 |
| Rubric, defence points, types other than files, drafts, team work | planned |

## Assignment types

| Type | The student hands in | Points come from | Priority |
|---|---|---|---|
| File | one or more files, see [files.md](files.md) | criteria | must |
| Text | text written in the browser | criteria | must |
| Code | program, see [code-tasks.md](code-tasks.md) | tests as a proposal, criteria | must |
| Quiz | answers, see [exams.md](exams.md) | automatic score as a proposal, criteria for free answers | must |
| Oral | nothing, the defence is the work | defence criteria | must |
| Offline | nothing in Examory: lab on real equipment, presentation, paper test | criteria | must |
| Project | parts with separate deadlines, usually from a team | criteria for each part, own defence points for each member | should |
| Diagram | UML diagram drawn in the browser | criteria | should |
| Notebook, Git commit, external tool | a notebook file, a fixed commit, a result of a tool | criteria | could, after the diploma |

## Requirements for the teacher

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-105 | must | teacher | `academics` shall offer the assignment types of the table above with the same rules for deadlines, criteria, defence and excuse. | A deadline change, an excuse and a rebooking work the same way for one assignment of every type. |
| FR-106 | must | teacher | `academics` shall store separate maximum points for the work and for the defence, each divided into criteria. | An assignment with 60 points for the work and 40 for the defence shows both parts with their criteria. |
| FR-107 | must | system | `academics` shall refuse to publish an assignment when the criteria of a part do not sum to its points. | 60 declared and 55 in criteria is refused with both numbers. |
| FR-108 | must | teacher | `academics` shall let the teacher set the defence of an assignment to none, optional or required. | Defence points above zero with the mode "none" are refused. |
| FR-109 | must | teacher | `academics` shall require the teacher to choose for an optional defence whether its points are a bonus or the work points are scaled to the full maximum without it. | The total of a student without a defence is checked for both rules, and the student sees the rule before the hand-in. |
| FR-110 | should | teacher | `academics` shall let the teacher describe levels of a criterion with points for each level. | Choosing a level fills in its points; other values inside the bounds stay possible. |
| FR-111 | must | system | `academics` shall grade all students of an assignment with the rubric version that is fixed at the first defence or the first published grade. | A later edit creates a new version and leaves the grading form of this assignment unchanged. |
| FR-112 | must | teacher | `academics` shall let the teacher set the number of attempts and whether the last or the best one counts. | With three attempts the fourth hand-in is refused; both counting rules give the expected points. |
| FR-113 | must | teacher | `academics` shall apply a late policy with a loss for each started 24 hours, a largest loss and a last moment for late work. | Hand-ins one second before and after each limit get the expected state and loss; defence points are never reduced. |
| FR-114 | must | teacher | `academics` shall let a teacher grade an oral or offline assignment without a submission. | The gradebook shows "no submission needed" for these types and never "missing". |
| FR-115 | should | teacher | `academics` shall let a teacher return work for revision with comments and a new date. | The student gets one further attempt until that date. |
| FR-116 | must | teacher | `academics` shall show affected students what changed in a published task and when. | A changed criterion text appears with old and new wording and gives one notice. |
| FR-117 | should | teacher | `academics` shall let the teacher state for each assignment which use of AI tools is allowed. | The rule is visible on the task page before the first upload. |
| FR-118 | must | teacher | `academics` shall let the teacher forbid uploads by AI agents for an assignment. | With the switch on, an agent upload is refused; otherwise the channel is stored as a neutral fact. |
| FR-420 | should | teacher | `academics` shall let the teacher divide a project into parts, each with its own deadline, criteria and points. | A project with two parts shows two deadlines and gives two receipts; a late first part does not change the state of the second. |

## Requirements for the student

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-119 | must | student | `web` shall show before the hand-in the task, accepted forms, own deadline, late policy, attempts left, all criteria with points and whether a defence is needed. | A student names the points for the defence and the deadline from this page alone (test with at least 5 students). |
| FR-120 | must | student | `academics` shall keep a draft of a submission and mark it clearly as not handed in. | A draft without a hand-in never counts as submitted, and the student gets a reminder before the deadline. |
| FR-121 | must | student | The server time of the hand-in action shall decide whether work is late. | The teacher view shows the hand-in time beside the upload time of each file; a changed device clock has no effect. |
| FR-122 | must | student | `academics` shall give a receipt with assignment, attempt number, file names, sizes, SHA-256 values and server time. | The receipt can be downloaded, and its hashes equal those of the stored files. |
| FR-123 | must | student | `academics` shall accept a new version of the work while attempts and time remain. | All earlier versions stay readable for the student and the teacher. |
| FR-124 | should | student | `academics` shall accept one submission for a team in every type except a quiz after each member has confirmed the membership. | A person who has not confirmed has no access to the work and gets no points from it. |
| FR-125 | should | student | `web` shall offer an editor for UML diagrams that stores the diagram as data and as a picture. | A saved diagram opens again without loss and can be compared by its data. |
| FR-126 | could | student | `web` shall let a student ask a question about an assignment, and let the teacher answer to one person or to all groups. | A private question is invisible to other students. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-7 | Adds types, points for work and defence, late policy, attempt rule, parts of a project (FR-105 to FR-113, FR-420) |
| FR-9, FR-10 | The receipt carries hashes; the hand-in action decides lateness, separate from the upload (FR-121, FR-122) |
| FR-16 | The rubric is split into work and defence and is fixed for the whole assignment (FR-106, FR-111) |
| Glossary, Assignment | The rubric was optional; criteria are now required for publication (FR-82) |

Peer grading between students is outside the scope. Acceptance scenario: AC-14 in [specification.md](../specification.md).
