# T-043 A grade is published only with a teacher passkey over the exact command

Owner: Aitbek. Phase: 1. Depends on: T-038, T-041, T-042. Size: L. YouTrack: LMS-92.

## Goal

A teacher saves drafts with a normal session. Publishing one grade or a whole group shows a list made by the server and needs one touch of the teacher's own passkey for exactly this list. A stolen cookie or a changed value cannot publish anything. Requirements: FR-294.

## Read

- `documentation/security/grade-ledger.md` (how a grade is published)
- `documentation/security/access.md` (step-up, new passkey of a staff member)
- `documentation/security/invariants.md` (INV-03, INV-21, INV-27)
- `documentation/architecture/decisions/ADR-004-grade-ledger.md`
- `web/src/lib/grading/api.ts`

## Do

1. `gradebook` keeps its own list of signing keys, so it can check a signature without trusting `web` or `identity`: table `signing_credential` with credential id, person, public key, model, backup flag, registered at, activated by, activated at, usable from, revoked at. Rows are added, never changed; activation and revocation are own rows.
2. Registration: the teacher registers the key in the web client after a fresh sign-in. A second staff member with the right to do so activates it after a check in person. It signs grades only after a waiting period (setting, 24 hours as the first value). The teacher gets a notice for each step. Two keys per teacher are recommended by the page.
3. The relying party id is the host of the application. Use `go-webauthn` (0.18.2 in the research). User verification is required. Store the backup flag and show it to the activating person; whether synced passkeys are enough for finals is an open question of the university, so make it a setting.
4. Drafts: `PUT /api/gradebook/v1/drafts/{item}/{student}` with `If-Match`. Private to the teaching team, no event, no notice, free to change.
5. `POST /api/gradebook/v1/commands/prepare` takes the drafts to publish. The server checks relation, mandate and versions and returns: the exact bytes (RFC 8785), a readable list with old value, new value and changes between pass and fail, count, lowest and highest value, nonce, expiry in 5 minutes, and the challenge.
6. The challenge is SHA-256 over the bytes, the nonce and the expiry. At most 200 grades per command (design value).
7. `POST /api/gradebook/v1/commands` takes the command id and the assertion. `gradebook` checks itself, in this order: channel `web`, person equals the author, key active and of this person, origin and relying party id, user verification flag, challenge, expiry, nonce not used, versions of all items unchanged, mandate, Cedar denials. Then it stores bytes and assertion with the command and appends all entries in one transaction with assurance `passkey`. All or nothing.
8. Answers: a changed or expired command, a used nonce, a foreign or not activated key give 403 with own codes and an audit row. A stale version gives 409 and the changed lines. The same `Idempotency-Key` returns the first result.
9. The old route that publishes with a session only is closed: `append` refuses assurance `session` from now on. Entries from before stay visible as "not signed".
10. Summary by a second channel: `gradebook` publishes `grade.batch_published` (ids, teacher, count) through the outbox. `notifications` (module of `core` after T-034) sends an e-mail through a small SMTP port. The address comes from `people`, or from `auth` until T-037. It says how many grades were published in the teacher's name and when, with a link. The page behind the link has the button "I did not do this", which reports the batch to the administrator on duty (FR-294). No grade, name or reason stands in the mail. Local tests use a mail catcher container. This way does not pass through `web`.
11. Until T-044 a wrong batch is corrected by a new command of the same teacher with a reason code; T-044 closes this.
12. A small command line tool `gradebook verify-command <id>` checks stored bytes and assertion without the running service.
13. Web: one publishing page that shows only server data, puts unusual lines first, and asks for the key. The key prompt opens after a click, never by itself. It loads no script from another host.
14. Write the remaining risk into the threat model: a taken-over web server can show one list and ask to sign another. The mail makes this visible afterwards.

## Done when

- A copied session cookie in another browser can read drafts and cannot publish. Today a session of a teacher is enough to publish.
- Refused in tests: one point changed after prepare, expired after 5 minutes, same assertion twice, key of another teacher, key not yet activated, key in its waiting period, missing user verification, another origin, a mandate that ended between prepare and submit.
- A batch of 200 grades is published with one touch, and a failure in line 150 leaves no entry at all.
- Tokens of all other channels and of an administrator are refused on `prepare` and `commands`.
- `verify-command` confirms a stored command and fails after one byte is changed.
- The mail arrives with `web` stopped after the commit, and a test finds no grade, name or reason in it.
- A Playwright test with a virtual authenticator walks from draft to published grade, and the student sees it.

## Do not

- No signature by code from Telegram, mail or an authenticator app.
- No key prompt per single grade during a lesson; drafts need none.
- No publishing by a job, an import, a change set or an agent.
- The spreadsheet view is T-082, rubric points are T-064.
