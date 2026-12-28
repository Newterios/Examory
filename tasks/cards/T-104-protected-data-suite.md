# T-104 Tests prove that no client except the web can touch grades or integrity data

Owner: Yerdaulet. Phase: 4. Depends on: T-097, T-098, T-099, T-103. Size: L. YouTrack: LMS-155.

## Goal

One command calls every route and every tool as every role and every client, and shows that protected data is unchanged. The same suite shows that all channels return the same deadline and that effective dates can be rebuilt from zero. Requirements: FR-315 to FR-317, FR-322.

## Read

- `documentation/security/invariants.md` (INV-01, INV-02, INV-07, INV-12, INV-16 to INV-20)
- `documentation/security/access.md`
- `documentation/security/threat-model.md`
- `documentation/engineering/testing.md`
- `documentation/architecture/events-and-apis.md`

## Do

1. Create `tests/protected` as a Go module with build tag `integration` and a target `make protected`. It runs against Compose and against the k3d cluster of T-046.
2. Sources of truth: the OpenAPI files of all services, `services/mcp/tools.yaml`, the bot actions, the command list of `examoryctl`, and the rights matrix of T-041. The suite generates its cases from them. A route or tool that is in none of the lists fails the build. Each tool, command and bot action also names the web page where a person can do the same, and one without a page fails (FR-322).
3. Roles: student, assistant, group teacher, course lead, programme head, dean's officer, registrar, administrator, a person with two roles, a person whose role has ended.
4. Clients: `web`, `cli`, `mcp-student`, `mcp-teacher`, bot, Mini App, and the service identities `defence`, `anomaly-scorer`, `integrity-scorer`, `files`, `analytics-api`. Give each non-web token all scopes that can be registered, so that the service itself is tested.
5. For each case send a valid body, an invalid body and a foreign object id. Expected answers come from the matrix. A foreign id and a missing id give the same 404.
6. Protected data: grade ledger and drafts in `gradebook`; signals, evidence and reviews in `integrity-review`; attendance marks; excuses, documents and orders in `absence`; question banks, answer keys and attempts in `exam`; hidden tests in `coderun`. Before and after each client run compute a hash per table over sorted rows with a read-only test role. Any difference from a non-web client fails and prints table and case.
7. Marker strings: put a different one into evidence, signal reason, certificate reason, answer key, hidden test, unpublished grade and draft comment. Search all answers, errors, events, logs, metrics, notices and audit rows. Name the only place where each marker may appear.
8. Broker test: with the Kafka identity of each service of T-032 try to write and read every topic. Only the listed pairs work.
9. Database test: with the role of each service try to select from and insert into protected tables of other owners. All are refused.
10. Fuzz the inputs of all MCP tools and bot buttons for a fixed time with a stored seed: wrong types, extra fields such as `role`, `channel`, `user_id` or `attempt_no`, very long text, old cursors.
11. Replay test: on seeded data of one invented trimester delete the projection of effective dates, rebuild it from revision 0 of all change sets and orders, and compare row by row.
12. One truth test: for 50 student and assignment pairs, including a group override, an extension by order and a moved lesson, read the due date through web API, calendar feed, `/deadlines` of the bot, `list_calendar` and `get_assignment`. All instants are equal.
13. Sharpness: test-only bad cases must make the suite fail: an MCP tool that writes a draft grade, a route without a matrix row, a broker right that is too wide, a scope `grades:write`.
14. Write a short table with date, commit, number of cases, refused calls and running time. CI runs the suite for each pull request that touches services, MCP, CLI, bot or the matrix, and every night on staging.

## Done when

- `make protected` exits with 0 on Compose and on k3d. Today the target does not exist.
- Each of the four bad cases of step 13 makes it exit with an error that names the case.
- The number of generated cases equals the product of the lists minus the written exceptions, and the report prints both numbers.
- No marker is found outside its allowed place.
- All hashes of protected tables are equal after the runs of all non-web clients.
- The rebuilt effective dates equal the live rows, and all five readers return the same instant for all 50 pairs.
- The threat model names this suite as the check for the matching rows, and `node scripts/ai/check.mjs` passes.

## Do not

- Do not weaken a refusal to make a case pass. A real hole becomes its own card; its details stay out of the public repository until it is fixed.
- Do not write expected answers by hand where the matrix can give them.
- Do not use real people, works or certificates as test data.
- Do not run the suite against production or systems of the university.
