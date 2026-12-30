# T-055 Every configuration edit is a change set with diff, approval and undo

Owner: Aitbek. Phase: 2. Depends on: T-040, T-043, T-054. Size: L. YouTrack: LMS-105.

## Goal

An edit from the web, the CLI, the teacher MCP server or an import becomes the same draft. The server shows what changes for whom, asks for the right approval, applies everything in one transaction and can undo it.

## Read

- `documentation/architecture/decisions/ADR-011-change-sets.md`
- `documentation/product/agents-and-bots.md`, section "Approval"
- `documentation/product/academic-model.md`, section "Change sets"
- `documentation/security/invariants.md`
- `documentation/architecture/decisions/ADR-012-delegated-access.md`

## Do

1. Create module `changes`: `services/core/internal/changes`, own schema and role. Requirements: FR-95 to FR-101 in `documentation/product/requirements/academic.md`.
2. Tables: `change_set` (run, author, channel, client id, state, risk class, base revision, plan hash, expiry 7 days, reason, `reverts`), `change_item` (object, key, before, after, warnings), `approval` (plan hash, user, method, used at, single use).
3. States: `draft`, `validated`, `awaiting_approval`, `approved`, `applied`; other ends `rejected`, `discarded`, `expired`, `stale`. An edit after validation goes back to `draft` and clears the approval. Guard them with a Go function and a trigger on INSERT and UPDATE.
4. Take the channel from the verified token on the server (T-039). A field in the request is ignored.
5. Plan: validate the input against the key list of T-054, resolve before and after, and return affected students, old and new dates, dates that move earlier first, and warnings. Warn about: a date outside the term or on a day without teaching, a date before the lesson it needs, three other deadlines of the group on that day, a value without effect because a stronger rule wins. Limit the number of items in one set and name the limit.
6. The plan hash is the SHA-256 over canonical JSON (RFC 8785) of the items, the affected rows and their results.
7. The server sets the class by effect and takes the highest class of all items. One click: room, material, news, lesson text. Fresh passkey: deadline, points, criteria, attempts, late policy, defence rules, quiz window after publication, and every unknown field. Passkey plus a second authorised person: weights, formulas and attendance threshold after publication. Grades, attendance marks and excuses are refused as items.
8. The passkey challenge is bound to user, change set, plan hash and an expiry of 5 minutes. Reuse the verifier built in T-043. Only a web session may approve; tokens of MCP, CLI, bot and imports get 403.
9. Rights: the course owner edits the run, a group teacher only the overlay of own groups. Check author, approver and every item at draft, approval and apply. The second approver is never the author. A deputy with an end date can stand in.
10. Before apply ask `gradebook` how many published grades the change touches, at plan and again at apply. If it does not answer, refuse to apply. If grades are touched, they stay as they are and the teacher gets a proposal through `gradebook`.
11. Apply in one transaction with the outbox: resolve again; if another edit raised the run revision but the effect hash is equal, accept it; otherwise mark the set `stale` (409). `changes` and `academics` share this transaction through the unit-of-work interface of ADR-002.
12. Revert creates a new change set with the stored before values and the same class rule. Notices that are not urgent wait some minutes (setting), so an early undo sends none.
13. Add export and import: YAML for a run and a CSV table of assignments by groups. Unknown keys are errors with file and line. Limit size, rows and YAML aliases. A CSV cell that starts like a formula is exported as text.
14. Route the direct edit endpoints of T-050 to T-054 through this module. The web form still needs one action for a simple edit.
15. Publish `policy.applied` on `lms.policy` with run, revision, change set id and count of affected students.

## Done when

- An edited, expired or reused approval and an old plan hash are each refused, and no row changes. It fails today, because the assignments API changes data directly.
- Two teachers change two different groups at once: both sets apply. The same place changed twice gives 409 for the second.
- A group teacher gets 403 for an item of another group in a set that also holds own items.
- A generated test sends every key through every channel; only the allowed combinations pass, and an unknown key asks for a passkey.
- With `gradebook` stopped, apply answers 503 and nothing changes.
- After a revert all effective rows equal those before the first change, and within the waiting time no notice was sent.
- An unchanged export imported again shows no difference; a broken file names file and line.
- No route changes course configuration without a change set id: a test over the OpenAPI file proves it.

## Do not

- No screens (T-077), no CLI (T-099), no MCP tools (T-098), no roster import (T-066).
- Do not return a token to the caller that applies the change.
- Do not build steps over several services; all configuration is in `core`.
