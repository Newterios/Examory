# Live coding

Read this when you build code tasks: the editor, the problem package, the runner, or the way a test result reaches the teacher.

Status: planned. Nothing exists on main. Open pull request #59 already has a submission kind `code` with numbered attempts and receipts; open pull request #38 compares Java code offline for research. Decision: [ADR-015](../architecture/decisions/ADR-015-code-runner.md). Services: [coderun and judge-node](../architecture/services/planned-services.md#coderun-and-judge-node).

## What people see

| Student | Teacher |
|---|---|
| Statement, examples, starter code, limits and criteria next to the editor | The task with its package version, groups, languages and criteria |
| Save state after each change: on this device, on the server, or not saved | A grid of the group: who started, who submitted, last result |
| "Run" with an example or own input; the output is a preview without points | Each submission with every test, time and memory |
| "Submit" gives a receipt with server time and the hash of the code | A suggested score for each criterion, to accept or change |
| Result by test group, as far as the teacher allows | A repeated run of the tests with a reason, in the web client |

A teacher can open the code of a student live and read-only during a class or an exam if the task is set up for it. The student sees a notice for as long as this is possible, and each opening is logged.

Three modes:

| Mode | Attempts | Feedback before the end |
|---|---|---|
| Practice | unlimited runs | everything except hidden inputs |
| Homework | limit set by the teacher | result by test group |
| Exam | limit set by the teacher | examples only, until the teacher releases results |

Languages at the start: Python, Java, Go, C++ and JavaScript. SQL follows as a second step, because a database needs its own preparation for each submission. One set of language images is fixed for a semester. Which versions and libraries the courses need is a question for the teachers.

## Problem package

A task is a folder in the [Kattis problem package format, version 2025-09](https://www.kattis.com/problem-package-format/spec/2025-09.html), plus one file `examory.yaml`. Version 2025-09 is still a [release candidate](https://www.kattis.com/problem-package-format/), so Examory fixes a tested subset of it.

| Part | Content |
|---|---|
| Statement | Kazakh, Russian, English |
| Examples | input and output that students see |
| Secret tests | groups with input, expected output and points |
| Solutions | right ones and wrong ones, with the expected result of each |
| Checker | optional program for tasks with several right answers |
| `examory.yaml` | languages, function signature, starter code, link from test groups to rubric criteria |

Life of a version: draft, validation, valid, published, retired. Validation runs all solutions on the same type of machine that judges students, and proposes the time limit from them. A published version does not change. After release or the first submission, a new version, other points, another deadline or more attempts go through a change set with a preview, and the teacher approves it in the web client. Secret tests are never stored in the public repository.

Test classes such as JUnit or pytest with secret checks are not supported at the start, because the expected answers would sit next to the student's code. A function task is possible: an adapter calls the function and returns its value as data.

## From code to grade

```mermaid
flowchart LR
  A[Editor] -->|draft| B[coderun]
  A -->|submit| C[core: receipt]
  C --> B
  B -->|code, one input| D[Executor: microVM]
  D -->|output, usage| E[Judge]
  E -->|signed result| B
  B --> F[gradebook: suggestion]
  F -->|teacher publishes| G[Grade]
```

1. The receipt is given when the code is stored. A full queue cannot cost a student the deadline.
2. The executor starts one Firecracker microVM for the job. It has no network card. Inside it, go-judge limits time, memory, processes and output, with a fresh container for each test. The VM is destroyed after the job.
3. The VM gets the code and one input at a time and returns output and usage. Expected outputs, checkers and points never enter it, so a program that prints "passed" gains nothing. The protocol has no field for a verdict.
4. The judge is a part of `coderun` on another host, which never runs student code. It compares, counts points and signs the result. If a checker or an interactive partner program is needed, it runs in a second VM.
5. `gradebook` verifies the signature and compares the code hash with the hash that `core` calculated itself from the stored bytes. The package hash, limits and attempt number must match too.
6. The score is a suggestion for a rubric criterion. The teacher accepts one work or a whole group in one confirmed step, and only that creates the grade, see [grade-ledger.md](../security/grade-ledger.md). A repeated run adds a new result and never edits a published grade.

No public route accepts a score. MCP servers, bot and CLI cannot start a repeated run, open live code or read secret tests. Exam tasks are closed to them completely.

If a job fails because of our system, it is tried at most three times on different hosts and then marked "needs review". A student never sees a system error as a wrong answer.

## Limits

All numbers are targets or design values. They are repeated with measurements before the first real use.

| Item | Value |
|---|---|
| Runs | 1 active and 1 waiting per student; final submissions have reserved capacity |
| Result shown for hidden tests | verdict and group points, no input, output or exact time |
| Draft saved on the server | p95 under 150 ms |
| Example run, click to output | see [performance.md](../engineering/performance.md) |
| Receipt of a submission | p95 under 500 ms |
| All results after an exam of 1,500 students | within 3 minutes; own simulation with assumed run times needs about 64 slots |
| Time near the limit (0.8 to 1.2 of it) | up to three runs, the best one counts |

Limits count by user. A whole class behind one campus address must not block itself.

## Without network

- Changes are written to an encrypted store in the browser first and then sent in numbered batches. A repeated batch is harmless.
- Python and JavaScript can run in the browser as a preview if their files were loaded before the connection was lost. The browser result is never graded.
- In an exam, at the deadline, the server submits the last confirmed draft if the student has not submitted by hand, in the language edited last. The attempt is marked `timed_out`. In homework nothing is submitted automatically.
- Code that arrives after the deadline is kept apart with its time. The teacher decides. A lost connection is never a risk signal.

The other exam rules are in [exams.md](exams.md).

## Similarity and recording

- Code similarity runs after the deadline. Starter code, the reference solution and parts found in most works are removed first, and short tasks get no signal. A result goes to `integrity-review` as `risk.plagiarism` and has no path to the grade.
- By default only the current draft and a few earlier snapshots are kept. Playback of typing needs the student's consent. A refusal has no effect and is not shown to the teacher.
- Paste counts are not part of ordinary code tasks. In exams the rules of [exam-integrity.md](../security/exam-integrity.md) apply. Pasted text is never collected.
- Detectors of AI-written code are not used: in a [study of five detectors](https://arxiv.org/abs/2401.03676) they performed poorly on code.

## Accessibility

The Tab key must not trap a keyboard user; the way out of the editor is written on the page. Results are readable by a screen reader and do not depend on colour. On a phone, statement, code and output become tabs.

## Where it runs

Judging needs our own Linux hosts with hardware virtualisation in Kazakhstan, at least two of the same type. A developer machine uses go-judge in a container, and production refuses to start in that mode. Modal serves only demo data and load tests, because student code can contain names. Open: who provides the hosts, and how many students take one coding exam together. Work items: see the [board](../../tasks/BOARD.md).
