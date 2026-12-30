# T-068 A code or SQL task is a folder that a teacher tests locally

Owner: Aitbek. Phase: 2. Depends on: T-031, T-053. Size: L. YouTrack: LMS-118.

## Goal

A teacher keeps a code or SQL task as a folder, runs all its tests on a laptop with one command and gets the same verdicts that the server will give. The judge compares outputs in a place that student code never enters.

## Read

- `documentation/product/live-coding.md`
- `documentation/architecture/decisions/ADR-015-code-runner.md`
- `documentation/architecture/services/planned-services.md`, section "coderun and judge-node"
- `documentation/architecture/events-and-apis.md`

## Do

1. Create the Go module `services/coderun` with importable packages `problem` (folder format), `judge` (comparison and points) and `executor` (interface), and a small program `cmd/problem`. T-099 will show the same commands in `examoryctl`, and T-091 adds the service around these packages. Requirements: FR-204 to FR-213 and FR-218 to FR-222 in `documentation/product/requirements/code-tasks.md`.
2. Contracts first, with the contract skill: OpenAPI for `/api/code/v1`, JSON Schema for `code.judged` v1 on `lms.code`, optional `package_sha256` in `assignment.published`, a protobuf for the messages between judge and executor, and the payload schema of a signed judgement (DSSE envelope, Ed25519). The executor messages carry source, one input, limits, output and usage. They have no field for a verdict, points or expected output.
3. Format: a tested subset of the Kattis problem package 2025-09 plus `examory.yaml`. This version is a release candidate, so pin the commit of the specification in the documentation and list the supported parts. `examory.yaml` holds languages, function signature, starter code, visibility and the link from each test group to one or more rubric criteria with points.
4. Points are integers in thousandths. The points of the groups must equal the maximum of the linked criteria.
5. Read a folder or a zip with limits for names, size, entries, depth and links, UTF-8 only. Errors name file and line. Statements may exist in Kazakh, Russian and English; one language is enough.
6. Commands: `init` creates a sample, `validate` checks the structure, `test` runs all solutions and compares them with their expected result. A wrong solution that passes is an error, and so is a right one that fails.
7. Interface `Executor`: `Compile`, `RunCase`, `Close`. First implementation: go-judge in a container for development, without network. It refuses to start when `APP_ENV=production`. The production one on Firecracker is T-092 and must pass the same tests.
8. Judge: compare tokens, with a tolerance for floats where the task says so. A checker or an interactive partner runs as a second, separate job; never use the pipe between two programs in one sandbox. Verdicts: `AC`, `WA`, `TLE`, `MLE`, `OLE`, `RE`, `CE`. A platform failure is `infra_error`, never a wrong answer, and ends as `needs_review` after three attempts.
9. Time near the limit (0.8 to 1.2 of it): up to three runs, the best one counts. `test` proposes a limit and says that only a measurement on the production host is valid.
10. Reproducible images pinned by digest for Python, Java, Go, C++ and JavaScript, read-only. Design versions: Python 3.14, Temurin 25, Go 1.27, GCC 16.2, Node 26. Check the newest patch release.
11. Function tasks: an adapter calls the function and returns the value as data; the comparison stays outside. Test classes with secret checks (JUnit, pytest) are refused with an explanation.
12. SQL tasks: PostgreSQL 19 in the sandbox with a database made from a template per test, a role without superuser rights, statement timeout and limits for memory and temporary files. Return typed rows. The task sets whether row order, column names and duplicates count and the numeric tolerance. Require at least two hidden data sets with the same tables. The platform database is never used.
13. Write seven sample packages: one per language, one function task, one SQL task. Their secret tests are invented for the samples and say so.

## Done when

- `go run ./cmd/problem test <sample>` gives the expected verdict for an accepted, wrong, slow, memory-heavy and crashing solution in all five languages. It fails today, because no code for this exists.
- 100 repeats of the samples give the same verdicts.
- A program that prints a success text, exits early or writes a result file gets zero points.
- A test over the protobuf finds no field for verdict, points or expected output.
- A query with constant rows passes the first data set and fails the second; statements that write, load extensions or read server files are refused.
- Five broken packages give five different messages with file and line; a fuzz test on zip input runs 10 minutes without a crash.
- With `APP_ENV=production` the local executor stops with an error.
- The sum check refuses a package whose groups give 35 points for a criterion of 40.

## Do not

- No service, drafts, queue or upload (T-091), no microVM (T-092), no pages (T-093, T-094).
- No Judge0, Piston or hosted sandbox, and no real student code in tests.
- Never put secret tests of a real course into the public repository.
