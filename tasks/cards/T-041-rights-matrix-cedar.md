# T-041 A rights matrix as data drives Cedar denials and refusal tests

Owner: Aitbek. Phase: 1. Depends on: T-035, T-039. Size: L. YouTrack: LMS-90.

## Goal

One reviewed file says for every route which role, client and object may use it and what each writable field can change. From it come refusal tests for every write route and every client. Cedar policies inside the services deny grade and attendance writes to MCP, console, bot, defence, ML and administrators. Requirements: FR-61.

## Read

- `documentation/security/threat-model.md`
- `documentation/security/invariants.md` (INV-01, INV-02, INV-06, INV-12, INV-19)
- `documentation/security/access.md`
- `documentation/architecture/decisions/ADR-007-authorization.md`
- `services/platform/httpx/middleware.go`

## Do

1. Create `services/platform/rights/matrix.yaml`. One row per method and route: service, action name, roles, needed relation, channels, step-up, answer for a stranger (404 or 403), audit yes or no. Fill it from the registered gin routes of all services (`Engine.Routes()`); compare with the OpenAPI files if T-031 is merged.
2. Add the class of each writable field: `free` (text, room, title of material), `confirm` (points, weights, criteria, deadline, late rule, attempts, defence flag, answer key, time limit, anything that can change a result), `web_only` (integrity settings, variants, shuffling, exam window after preparation, excuse decision). Default for a new field: the build fails until it has a class. T-055 takes its risk classes from here.
3. Test in every service: registered routes and matrix rows are equal in both directions, and the declaration in code (T-039) equals the row.
4. Generate the refusal tests from the matrix. For each write route: every role that is not listed, every channel that is not listed, an ended role, a foreign course, a foreign group, an id that does not exist, no token. Expected status comes from the row. Reads get the same for role, foreign object and channel.
5. The generated suite compares hashes of the tables `grade_revisions` or the ledger, `reviews`, `attempts`, `answers` and `audit_log` before and after all refused calls. Only `audit_log` may grow.
6. Cedar in `services/platform/denials` with `cedar-go` (1.9.5 in the research, check advisories). Principal types: person through web, person through another client, service, scorer, administrator. Actions: grade draft, publish, correct, rollback, attendance mark, attendance correction, excuse decision. Policies only forbid. One policy file per service, embedded in the binary.
7. Call it in `gradebook` before the use case and again inside the transaction that writes. The policy file for attendance and absence is written and tested here; T-056 and T-059 connect it.
8. Prove in CI with the symbolic checks of Cedar (`cedar-policy-symcc` with `cvc5`) that each forbidden principal type can never publish, correct or mark. A counterexample is printed and the job is red. Keep one deliberately bad policy as a test of the job.
9. The proof runs on the Rust and Lean model, the service runs `cedar-go`. Generate at least 10,000 requests and compare the decisions of both engines. Write the limit into the package README: the proof covers the policy text. It relies on the right principal type, which comes from the verified token.
10. Kafka and database rights belong to the matrix too: per service the topics it may write and the roles it uses. Compare with `deploy/kafka/topics.yaml` and with the grants in the databases. A test publishes on `lms.grades` and `lms.reviews` as every other service and expects a refusal.
11. In `threat-model.md` give each control the path and name of the test that proves it, or the word "planned" with the card number. A script checks that the named tests exist. Add data flows for web, MCP, console, bot, defence, ML and dean's office where they are missing.
12. Ask all three members to review the matrix.

## Done when

- The generated suite calls every write route of all services with every channel and role. Today only hand-written cases per service exist, and a new route without a test is not noticed.
- Removing one row, adding a route without a row, or a field without a class makes CI red.
- An administrator token, a scorer identity and tokens of `cli`, `mcp-teacher` and `telegram` get a refusal on all grade routes, and the grade rows have the same hash after the whole suite.
- The symbolic check passes for the real policies and fails for the bad one.
- `cedar-go` and the Rust engine give the same decision on all generated requests.
- Every control in `threat-model.md` names an existing test or a card.
- The pull request has three approvals.

## Do not

- Cedar does not answer relations; that is OpenFGA (T-040).
- No allow rules in Cedar that open something another layer refuses.
- Do not call this a proof that the whole system is safe.
- Network rules of the cluster are T-145.
