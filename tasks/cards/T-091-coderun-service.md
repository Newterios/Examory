# T-091 Code drafts, runs and signed results have a service of their own

Owner: Yerdaulet. Phase: 3. Depends on: T-055, T-064, T-068. Size: L. YouTrack: LMS-141.

## Goal

Service `coderun` stores drafts, freezes the submitted version, queues runs fairly and gives each submission a signed result. `gradebook` checks the signature and the hashes and shows the points to the teacher as a proposal. Requirements: FR-197 to FR-199, FR-201, FR-202, FR-211, FR-220 to FR-225.

## Read

- `documentation/product/live-coding.md`
- `documentation/architecture/decisions/ADR-015-code-runner.md`
- `documentation/architecture/decisions/ADR-018-jobs-and-long-processes.md`
- `documentation/architecture/services/planned-services.md` (section "coderun and judge-node")
- `documentation/security/grade-ledger.md`
- `docs/03_architecture/events.md`

## Do

1. Create `services/coderun` by `.agents/skills/new-service/SKILL.md` with two programs: `cmd/coderun` (API, queue) and `cmd/judge` (compare, score, sign). They have separate identities. The judge alone holds the signing key and reads expected outputs. Neither runs student code; T-068 gives the package library, the judge core and the local executor.
2. Tables: `problem`, `problem_version`, `code_task` (one per assignment: mode `practice`, `homework` or `exam`, languages, feedback level, limit of judged attempts, map from test groups to rubric criteria), `draft`, `draft_update`, `code_source` (by SHA-256), `run` (no score column), `judgement`, `test_result`. Points are integers in thousandths. No table, column or role for grades.
3. Drafts: `POST /api/code/v1/drafts`, `POST /drafts/{id}/updates {client_id, client_seq, base_version, changes}`, `GET /drafts/{id}?since=`. Unique `(draft_id, client_id, client_seq)`. Positions count UTF-16 units, because the editor runs on JavaScript strings. Without consent keep only the current text and a few snapshots; merge updates at once. Delete unsent drafts after the term of the data file (T-047). For exam tasks accept the attempt token of T-048 for this one task, checked with a local key set, and add this to `documentation/security/access.md`.
4. Runs: `POST /drafts/{id}/runs {input?}` and `GET /drafts/{id}/events` as server-sent events with a comment every 15 s and polling as fallback. One running and one waiting run per student; a newer waiting run replaces the older one.
5. Submit goes to `core`, module `academics`, with `{draft_id, version}` and an idempotency key. `core` stores the receipt time on arrival, calls the internal freeze route, fetches the bytes, computes the hash itself and keeps its own copy. The receipt shows this hash and does not wait for the tests. `submission.created` with kind `code` starts the judgement.
6. Deadline in exam mode: when no manual submission exists, freeze the last confirmed draft in the language edited last, reason `timed_out`, receipt time = deadline. Homework is never submitted automatically. Text that arrives later is stored apart with its time for the teacher. Spread these freeze jobs over some seconds.
7. Queue: use one lease system. Table `judgement` with `FOR UPDATE SKIP LOCKED`, class (`final`, `interactive`, `practice`, `rejudge`), lease expiry and nonce. Reserve slots for `final`. River does the short jobs only: freeze, package validation, cleaning. An executor connects from outside with mutual TLS: `Lease`, `Complete` (bytes and usage only), `Heartbeat`. A result with an old nonce is refused.
8. States: `queued`, `leased`, `judged`, `infra_error`, `needs_review`. At most three tries on different hosts, then `needs_review` for student and teacher. When other jobs pass on the same hosts, class the failure as a runtime error of the program. Never show a system fault as a wrong answer.
9. Signature: DSSE envelope, Ed25519, one key of the judge process, changed each semester, payload type `application/vnd.examory.judgement.v1+json`. Fields: submission, attempt number, source hash, package hash, image digest, limits, verdict for each test, points, sequence number.
10. `gradebook`: verify the signature, compare source and package hash with the values from `core` (optional `package_sha256` in `assignment.published`), require every sequence number to be present, then create a proposal for the mapped criteria. A refused result raises an alert and creates nothing.
11. Event `code.judged` v1 on `lms.code` through the outbox: ids, points, verdict, counts, reference to the envelope. No code, output or names of hidden tests. If T-068 did not add `docs/03_architecture/schemas/code.judged.v1.schema.json`, add it with `.agents/skills/change-contract/SKILL.md`.
12. Changes of package, points or attempts after release or after the first submission are a change set (T-055). Rejudge: only the web, only a teacher, with a reason, a preview of how many results change, lowest queue class. The CLI may validate and push drafts of packages.
13. Export for an appeal (FR-225): `GET /api/code/v1/submissions/{id}/export` returns the code, package hash and version, image digest, limits, signed envelope and the command that repeats the run. The teacher also gets the full package. The student gets no hidden input and no expected output, and the page says that the teacher can repeat the hidden tests.

## Done when

- End to end on the local executor: draft, submit, receipt, judgement, signed envelope, proposal in `gradebook`, and no published grade. It fails today, because the service does not exist.
- Property test: 10,000 random edits with emoji and Kazakh letters give the same text in Go and in CodeMirror.
- Killing `coderun` during a submit and an executor during a job loses no receipt and creates no second judgement.
- With all executors stopped a submission still returns its receipt.
- `gradebook` refuses a changed byte, an old nonce, a result for another submission, another package hash, an unknown key, a gap in the sequence and points edited directly in the `coderun` database.
- One account with 1,000 run requests does not move the waiting time of 199 others over the target; the numbers are in the pull request.
- Marker words in hidden tests appear in no response, event or stream of a student session.
- Another student gets 404 for a draft. MCP, bot and CLI tokens are refused on drafts, live reading, rejudge and hidden tests.
- A second person repeats the verdicts from the export of the teacher on another machine, and the export of the student contains no marker word of a hidden test.

## Do not

- No microVM here (T-092) and no screens (T-093, T-094).
- No score field in any public route and no path from `coderun` to publish a grade.
- No playback of typing and no paste counts for ordinary tasks.
- No similarity check; that is T-119.
