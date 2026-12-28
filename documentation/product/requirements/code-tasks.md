# Requirements: code tasks

Read this when you build or test programming tasks in the browser, hidden tests, the code runner or the test score.

Status: every requirement on this page is planned; nothing exists on main or in an open pull request. A detector for similar Java code is in open pull request #38 as an offline study. Design: [live-coding.md](../live-coding.md). Reason: [ADR-015](../../architecture/decisions/ADR-015-code-runner.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

`coderun` keeps tasks, drafts and the queue, compares the output and signs the result. `judge-node` runs the code. The receipt of a hand-in comes from module `academics` of `core`, as for every assignment. Languages at the start: Python, Java, Go, C++, JavaScript as must, SQL as should.

## Student

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-195 | must | student | `web` shall show the task, sample tests, a code editor and the results on one page. | A task is solved from opening to hand-in without leaving the page, at 1440 px and at 360 px. |
| FR-196 | must | student | The editor shall be usable with the keyboard alone and show how to leave the editing area. | A keyboard-only run of the whole task passes, also at 200 % zoom. |
| FR-197 | must | student | `coderun` shall run the code against the sample tests or against input typed by the student. | The student sees output, errors and time of this run. |
| FR-198 | must | student | `coderun` shall save the draft while the student types and restore it after a reload, a crash or a lost connection. | At most 3 seconds of typing are lost in a killed tab (target); confirmed text is never lost. |
| FR-199 | must | student | `academics` shall give the receipt when the code is stored, without waiting for the tests. | With a stopped runner the hand-in still returns a receipt in time. |
| FR-200 | must | student | `web` shall show for each group of tests its points and one verdict: accepted, wrong answer, time limit, memory limit, output limit, runtime error or compile error. | One sample program for each verdict gets exactly this verdict. |
| FR-201 | must | system | `coderun` shall never show input, expected output or error text of a hidden test to a student. | Marker words placed in hidden tests appear in no answer of a full student session. |
| FR-202 | must | student | In exam mode `coderun` shall hand in the last saved code at the end when the student has handed in nothing. | The submission uses the language edited last and is marked as handed in by timeout; homework is never handed in automatically. |
| FR-203 | could | student | `web` shall run practice code in the browser without the server. | The result is marked as a preview and is not stored as a score. |

## Teacher

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-204 | must | teacher | `coderun` shall store a task as a package with text, limits, starter code, samples, hidden tests in groups with points and a reference solution. | One package works in the web client, with `examoryctl` and in a new course run. |
| FR-205 | must | teacher | `coderun` shall refuse to publish a package until its reference solution passes all tests on the production kind of host. | A package with a wrong expected output is refused, and the failing test is named. |
| FR-206 | must | system | `coderun` shall keep a published package version unchanged. | A change creates a new version; for an open task it takes effect only through an approved change set. |
| FR-207 | must | teacher | `coderun` shall offer the modes practice, homework and exam, each with its limit of attempts and its level of feedback. | In exam mode the student sees only the samples until the release; in homework the points of each group of tests. |
| FR-208 | must | teacher | `coderun` shall let the teacher choose the allowed languages for a task. | All students of a task get the same compiler and library versions. |
| FR-209 | should | teacher | `coderun` shall let the teacher connect groups of tests with criteria of the rubric. | Tests give 40 points to one criterion while style and defence stay for the teacher. |
| FR-210 | must | teacher | `examoryctl` shall create, test, check and upload a package from a folder. | The same folder gives the same verdicts on the laptop and on the server; time limits are measured only on the server. |
| FR-211 | must | teacher | `coderun` shall repeat the tests for one or all submissions after the teacher gives a reason on the web page. | Old results stay, the page shows how many change, and published grades stay the same. |
| FR-212 | should | teacher | `coderun` shall support tasks with several files and tasks that ask for one function. | The function returns its value as data, and the comparison happens outside the virtual machine. Test classes with secret checks are left for later. |
| FR-213 | should | teacher | `coderun` shall check an SQL task on several hidden data sets with the same tables. | A query that returns constant rows fails; the task database is separate from the platform database. |
| FR-214 | should | teacher | `coderun` shall offer a published list of libraries for each language. | The list does not change during a term except for security updates. |
| FR-215 | should | teacher | `web` shall let the teacher read the current code of a student in a task that is set up for it. | The student sees a notice while this is possible, and each view is recorded. |
| FR-216 | could | teacher | `web` shall show which groups of tests fail for most students of a group. | The table contains no names. |
| FR-217 | could | teacher | `coderun` shall give each student a separate data set made from a stored seed. | A constant answer copied from another student fails. |

## Runner and score

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-218 | must | system | `judge-node` shall run every job in a separate virtual machine without network and credentials and destroy it after the job. | A set of hostile programs changes nothing on the host, and a second job finds no file or process of the first. |
| FR-219 | must | system | `coderun` shall compare output with the expected result on a host that never runs code of a student. | A program that prints a success text, ends early or replaces the test library gets zero points. |
| FR-220 | must | system | `gradebook` shall accept a test score only with a valid signature and with matching hashes of the code and the package. | A changed score, an old result and a result for another submission are each refused. |
| FR-221 | must | teacher | A test score shall stay a proposal for the criteria until the teacher releases it. | Judging alone creates no grade; one confirmed action can release a whole group (FR-290). |
| FR-222 | must | system | `coderun` shall report a failure of the platform as a failure of the platform and repeat the job at most three times. | After the third failure the state is "needs review" for student and teacher, and no verdict "wrong answer" appears. |
| FR-223 | must | system | `coderun` shall allow one running and one waiting job per student and reserve capacity for final hand-ins. | One account with 1,000 requests does not move the waiting time of 199 others outside the target. |
| FR-224 | must | student | `coderun` shall keep a history of typing only with the student's consent. | Without consent only the draft and a few snapshots remain; the refusal is not shown to the teacher, and pasted text is never stored. |
| FR-225 | should | student | `coderun` shall export code, package version, signed result and the repeat command for an appeal. | A second person repeats the result from the export. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-7, FR-9 | Code is typed in the browser and becomes a submission of the kind `code` (FR-195, FR-199) |
| FR-17 | A test score is one more proposal and never a grade (FR-221) |
| FR-21, FR-22 | Similar code is compared without starter code, see [integrity-and-ml.md](integrity-and-ml.md) |
| Section 6.3, uploads | ZIP of code stays possible as a file assignment |

Acceptance scenario: AC-17 in [specification.md](../specification.md).
