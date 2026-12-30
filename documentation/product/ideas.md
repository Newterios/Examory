# Ideas, ranked

Read this when you choose what to build next, want to propose a feature, or need to know who else has done something similar.

The pool was collected on 28 December 2026 from research on other learning systems and on each part of Examory. None of the ideas is finished on main. Open pull requests hold first pieces of some: quizzes (#31), file submissions with one deadline per group (#59), teacher grades with history (#56), the in-app inbox (#54).

How the order was made: first what most students or teachers meet every week and what other ideas depend on, then the strength of the proof, then effort. The order is a judgement of the team; there is no score behind it. Actual work and its order are on the board, see [BOARD.md](../../tasks/BOARD.md).

- Effort is an estimate of size: S one task, M several tasks, L a whole area.
- "Proven by" names a product or study that has the feature or a close one. "Own proposal" means that no example was found or checked, so it needs a test with real users.
- Diploma means planned in phases 1 to 6; the campus map comes at the very end of the diploma. Later means after the diploma.

| # | Idea | Who gains | Effort | Proven by | Scope |
|---|---|---|---|---|---|
| 1 | One agenda of lessons, deadlines, defences and exams over all courses | students | M | Artemis calendar | diploma |
| 2 | Course defaults with differences per group and student, and an answer to "why this date" ([academic model](academic-model.md)) | teachers, students | M | [PrairieLearn access rules](https://www.prairielearn.com/about/blog/assessment-access-control); the explanation is an own proposal | diploma |
| 3 | Excuse once: the dean's office decides, then attendance, deadlines and defence sign-up follow the order ([excused absence](excused-absence.md)) | students, dean's office | L | [Purdue](https://purdue.edu/odos/support/staff/fs-class-absences.php) for central checking, [Flextensions](https://berkeley-cdss.github.io/flextensions/instructors) for extensions; the chain is an own proposal | diploma |
| 4 | Defence as a part of the assignment: needed or not, points, allowed lessons, sign-up from the same page ([assignments](assignments.md)) | students, teachers | M | Submitty checkpoints and [queue](https://submitty.org/grader/queue); the link is an own proposal | diploma |
| 5 | Rubric with points per criterion, visible before hand-in | students, teachers | M | PrairieLearn, Submitty | diploma |
| 6 | Structured syllabus as the source of weeks, weights and the PDF | students, teachers | M | Simple Syllabus at Purdue | diploma |
| 7 | Change sets: preview, diff, approval and undo in web, CLI and MCP | teachers | M | [saved plans of OpenTofu](https://opentofu.org/docs/cli/commands/plan/), MDXCanvas | diploma |
| 8 | Fair defence draw with ranked days and public randomness ([defence queue](defence-queue.md)) | students | M | the owner's earlier queue product | diploma |
| 9 | Exam answers kept on the device, with three states: saved here, saved on the server, not saved ([exams](exams.md)) | students | L | own proposal | diploma |
| 10 | Grade history that shows any later change, with outside witnesses ([grade ledger](../security/grade-ledger.md)) | students, university | L | transparency logs; use for grades is an own proposal | diploma |
| 11 | Code tasks with visible and hidden tests and points per test ([live coding](live-coding.md)) | students, teachers | L | Stepik, CodeGrade | diploma |
| 12 | Detector that states its false-positive rate or says "not enough data" ([ML plan](../ml/plan.md)) | students, teachers | L | conformal calibration in research; use here is an own proposal | diploma |
| 13 | Grade first, see signals after: points are saved before the teacher opens a signal | students, teachers | S | own proposal | diploma |
| 14 | Student sees a released signal, the evidence limits and a place to explain | students | M | own proposal, required by FR-27 | diploma |
| 15 | MCP servers for students and teachers, closed by default, drafts only for teachers ([agents](agents-and-bots.md)) | students, teachers | L | [Artemis agent access](https://github.com/ls1intum/Artemis/blob/develop/documentation/docs/admin/agent-access.mdx), [Google Classroom MCP preview](https://developers.google.com/workspace/classroom/reference/mcp?hl=en) | diploma |
| 16 | Telegram and web push notices with quiet hours and a choice of immediate, daily or weekly | students | M | Canvas preferences, Moodle Telegram plugin | diploma |
| 17 | Timetable that knows holidays and moved working days | students, dean's office | S | [Artemis tutorial groups](https://github.com/ls1intum/Artemis/blob/develop/documentation/docs/instructor/communication-support/tutorial-groups.mdx) | diploma |
| 18 | Course check before publishing: missing rubric, placeholder date, defence without a lesson, too many deadlines of a group on one day | teachers, students | S | own proposal; placeholder dates were [seen in the present system](university-today.md) | diploma |
| 19 | PDF comments and rubric on one screen that works with a keyboard | teachers | L | Canvas and Gradescope; barriers found in Gradescope show what to avoid | diploma |
| 20 | Practice exam and device check before a real exam | students | S | Bluebook | diploma |
| 21 | Exam rehearsal: a synthetic exam of the planned size the evening before, results published with the hardware | university, team | M | [Artemis load tests](https://docs.artemis.tum.de/admin/scaling) | diploma |
| 22 | Test run of a quiz by the teacher before it opens | teachers | S | Artemis test runs | diploma |
| 23 | Correction of a wrong question after the exam, with a preview of the effect on each student | teachers, students | M | own proposal | diploma |
| 24 | More question types: number, matching, ordering, gaps, Parsons, code tracing | teachers, students | L | [Stepik](https://stepik.org/course/1/promo), PrairieLearn | diploma |
| 25 | Question pools and variants frozen at publication | teachers | L | Artemis, PrairieLearn | diploma |
| 26 | Import of questions from Moodle, with a preview | teachers | M | [PrairieLearn QTI import](https://www.prairielearn.com/about/blog/qti-content-importing) for a similar format | diploma |
| 27 | Hand-in receipt with file hash and server time that can be checked later | students | S | own proposal | diploma |
| 28 | What-if calculator: points still needed for a target grade | students | S | Canvas What-If grades | diploma |
| 29 | Attendance forecast: "what if I miss Friday", excused hours shown apart | students | S | own proposal | diploma |
| 30 | Question about one criterion of a released grade | students | S | Submitty grade inquiry | diploma |
| 31 | Notice to the teacher about grades published under their name, with a button to report a problem | teachers | S | own proposal | diploma |
| 32 | Team hand-in with an individual defence score | students, teachers | M | Artemis and Submitty teams; the individual part is an own proposal | diploma |
| 33 | Defence with a small change: the student edits their own solution live | teachers | S | [study of oral exams with live coding](https://arxiv.org/abs/2601.10691), 58 students | diploma |
| 34 | SQL tasks: practice in the browser, grading on hidden data on the server | students | M | Stepik SQL steps | diploma |
| 35 | Private calendar feed that can be revoked | students | S | Artemis calendar subscription | diploma |
| 36 | Roster import from CSV or XLSX with a preview; OneRoster as a second format | administrators | M | [OneRoster 1.2](https://standards.1edtech.org/oneroster) | diploma |
| 37 | Course tutor that cites the material, gives hints first and is closed in exams | students | L | Artemis Iris, CodeGrade assistant | later |
| 38 | UML editor in the browser, graded by rubric | software engineering students | M | [Apollon in Artemis](https://github.com/ls1intum/Apollon) | diploma |
| 39 | Room in the timetable opens the campus map ([campus map](campus-map.md)) | new students, guests | L | MazeMap with TimeEdit | diploma, last |
| 40 | Mock exam where volunteers agree to break the rules in set ways: a first labelled data set | team, research | M | own proposal; needs consent and approval by the university | later |
| 41 | Similar answers grouped and graded together | teachers | M | Gradescope answer groups | later |
| 42 | Practice from missed topics after grades are released | students | M | Artemis practice mode | later |
| 43 | Questions about the student's own code before a defence, without a score | teachers | M | [Artemis Metis](https://github.com/ls1intum/Artemis/blob/develop/documentation/docs/admin/metis.mdx); it sends code to a language model | later |
| 44 | External tools through LTI 1.3 | teachers | L | Canvas, Moodle, Open edX; [standard is final](https://standards.1edtech.org/lti/) | later |
| 45 | Hand-in of a fixed commit of a Git repository | students | L | [Classroom 50](https://github.com/foundation50/classroom50), Artemis | later |

## Conditions

- Every new question type says whether the anomaly detector supports it. Until its thresholds are checked on that type, the result is "not assessed".
- Types and channels come one by one after one complete path works: assignment, rubric, hand-in, defence, released grade.
- Ideas 28 to 31 show or report grades and attendance. They never write them, see [invariants.md](../security/invariants.md).
- Code of PrairieLearn, Submitty, Artemis or another product is not copied. Its licence is checked before any part is reused.

## Requirements without a building card

Every requirement from FR-59 to FR-420 is named by a card or stands here. T-153 goes through this list with the owner. A wanted one becomes a card.

| Requirement | What | Reason |
|---|---|---|
| FR-63, should | sign-in with the account of the university | needs a sign-in service and an answer of the university; Keycloak can take it as a second source |
| FR-126, could | question about an assignment | news, questions about a criterion and office hours come first |
| FR-162, could | check of a certificate in a state source | needs access that only the university can get |
| FR-217, could | own data set for each student | needs a checked generator; after the ordinary judge has worked for one term |
| FR-235, could | several photos joined into one PDF | phones can already make a PDF; single pictures are accepted |
| FR-245, could | two versions of a document side by side | the comments of T-084 stay with their version, which covers the main need |
| FR-259, should | versions of a question with different numbers | needs the runner of T-092 and the bank of T-089; question pools give variants until then |
| FR-277, could | printed exam with a code and scans | needs reading of scans, which is later (L9) |
| FR-307, could | two independent markers | first one marker with correction and appeal; T-127 collects double marks for research only |
| FR-335, could | deadlines and draft upload in `examoryctl` for students | web, calendar feed, bot and MCP already show deadlines |
| FR-359, could | proposing a talk about a work | T-120 already lets the student explain; office hours can be booked in T-080 |
| FR-404, should | public course catalogue and syllabi | needs the permission of the university; T-135 builds the switch, which is off |
| FR-405, should | public news | the same permission |
| FR-419, could | report of a wrong room | after the map is used |

Some requirements are named by a card that comes after the diploma or only when a condition holds:

- T-152: FR-366, FR-378 and FR-379. FR-366 holds as long as no indicator of AI-written text exists. FR-379 counts from the day a tutor exists.
- T-151: FR-251, a copy of course material on storage abroad. It is built only when measured traffic shows the need.
- T-153: FR-103 (Moodle course), FR-407 (public demo) and the teacher functions behind the switch of FR-342.
- FR-246 has a player in T-075. Own storage of video has no design yet.

Six question types of [exams.md](requirements/exams.md) have no card either: a code question inside a quiz (must), an SQL question, marking a place on a picture and a diagram (should), formula and audio answer (could). T-091 and T-085 build code tasks and diagrams only as assignments, so the code question needs a card before FR-253 can be accepted. They follow after the types of T-087, T-085 and T-154.

## Decided against

| Idea | Reason |
|---|---|
| Grade given by a model without a teacher | breaks the main rule of the product |
| Voice examiner for the defence | in two cohorts 83 % and 63 % of respondents found it [more stressful than a written exam](https://arxiv.org/html/2603.18221) |
| Writing surveillance as proof of authorship | a [university pilot](https://oit.colorado.edu/node/32396) did not find enough evidence for wider use |
| Peer scores as part of the final grade | other students would decide a grade |
| Public ranking with names | shows results of other people |
| Own lockdown browser | Safe Exam Browser exists |
| Reading data from the present university systems without an agreement | see [university-today.md](university-today.md) |

## Adding an idea

Add a row with who gains, effort and proof, and give it a place in the order by the rule above. Keep the table at 45 rows: a weaker idea leaves. When an idea is chosen, it becomes a card on the board and its description moves to the page of its topic.
