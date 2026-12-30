# T-142 Unusual actions leave protected evidence and reach a person

Owner: Yerdaulet. Phase: 6. Depends on: T-043, T-059, T-133. Size: L. YouTrack: LMS-186.

## Goal

Records of grade, role, consent, evidence and certificate actions leave the service database for a store that the service administrators cannot change, and an unusual action calls a person.

## Read

- `documentation/security/threat-model.md` (T-01 to T-05, T-14, T-28)
- `documentation/security/grade-ledger.md`
- `documentation/security/access.md` (who may read what)
- `documentation/operations/observability.md` (alert rules, two channels)
- `services/grading/internal/adapters/postgres/migrations/0001_init.sql` (present `audit_log`)
- `documentation/architecture/events-and-apis.md` (topic `lms.audit`)

## Do

1. Inventory: today `auth` and `grading` have an append-only `audit_log`; quizzes, courses, files, assignments and notifications have none, and no route reads the audit. List every action of NFR-16 with its service and whether a record exists.
2. One schema `audit.recorded` for all services: actor, acting client (web, MCP, CLI, bot, service), role used, action, target type and id, purpose where needed, outcome including refused, time, trace id. Forbidden fields: names, e-mail, answers, points, reasons, medical words, tokens, search text.
3. Write the record in the same transaction as the action, through the shared package in `services/platform`. For reading evidence or a certificate the record comes first; when it cannot be stored, the document does not open.
4. Move records through the outbox to `lms.audit` and from there to a separate audit store in Kazakhstan with its own account. The writer may append and may not read, change or delete. Service administrators and cluster operators have no write right there.
5. Once a minute compute a hash over the batch and hand it to the notary log of T-136 if it is merged, otherwise store it with the other account. No chain per row: it would force all writers to wait.
6. Database access: pgAudit for `gradebook`, `absence`, `integrity-review` and `exam`. Statements of a person or of a role other than the service are exported at once. Statement parameters are not logged, because they contain personal data.
7. Alerts as rules in Git with one runbook section each: many corrections or grade publications by one actor in a short time, an invalid signature or a rejected ledger entry, a grade write attempt by MCP, CLI, bot or ML, many evidence or certificate reads by one person or outside the own assignment, a new staff passkey followed soon by a publication, any direct change in a protected database, silence of the audit stream.
8. Thresholds start as proposals. Run them against two weeks of simulated normal use, including a grading evening with 200 grades, and count false alarms before switching on paging.
9. Break-glass: direct database access in an emergency needs a request with reason, approval of a second person, a personal role that ends after a set time, and a full record. A review by the second person closes it within one working day. Without review it stays open on the dashboard.
10. Read access: `GET /v1/audit` for people with the audit role, filtered by scope, with paging. Reading the audit is itself recorded. The administrator role alone is not enough.
11. Write the breach checklist: who decides, what is preserved, notice to the authority within one working day after a breach is found (law 94-V, article 25), text prepared, owner and university send it.
12. Drill each alert once on staging and record time to alarm, time to a person, and what was missing.

## Done when

- A test performs every NFR-16 action, allowed and refused, and finds its record in the separate store. This fails today for five services.
- With application, service administrator and cluster operator credentials, every try to change or delete an exported record is refused.
- An UPDATE by hand in a copy of the gradebook database raises an alert within 5 minutes (target).
- Marker words from a certificate, an answer and a comment are not found in the audit store or in alerts.
- With the audit database stopped, evidence and certificates do not open, and exam answers are still saved.
- A break-glass role stops working at its end time without a person.
- There is one dated drill record for each alert, and the grading evening raises no page.

## Do not

- Do not use the audit to rank students or teachers or to measure working time.
- Do not write points, reasons or names into records or alerts.
- Do not make exam answer saving wait for the audit store.
- Do not install a full SIEM. Rules and drills come first.
- Do not send a notice to an authority or to people outside the team.
