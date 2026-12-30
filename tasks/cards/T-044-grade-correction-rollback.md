# T-044 A correction needs a reason and a second person, a wrong batch can be rolled back

Owner: Yerdaulet. Phase: 1. Depends on: T-043. Size: M. YouTrack: LMS-93.

## Goal

After publication a grade changes only through a request with a reason and the signature of a second authorised person. A whole wrong or forged batch can be rolled back by two people as new entries. The student sees every step of the history. Requirements: FR-291.

## Read

- `documentation/security/grade-ledger.md` (life of a grade, indirect changes, open questions)
- `documentation/architecture/decisions/ADR-004-grade-ledger.md`
- `documentation/security/access.md` (second signature)
- `documentation/security/invariants.md` (INV-04, INV-05)
- `documentation/operations/runbooks.md`

## Do

1. Correction request in `gradebook`: table `correction` with entry, new points, reason code, optional note, author, state `requested -> approved | rejected | withdrawn | expired`, times. The author signs the request with the passkey as in T-043. The challenge covers the old entry, its hash, the new value and the reason.
2. `POST /api/gradebook/v1/corrections`, `GET` list of requests that wait for me, `POST /corrections/{id}/approval`, `POST /corrections/{id}/rejection`. The approver signs the same digest. Only then `append` writes the new entry with `supersedes`, actor and approver.
3. Rules in the API and again in the database function: approver and author differ, both have a valid mandate, the approver has the capability `approve` for this course, the old entry is still the latest. A person with two roles never approves the own request.
4. Reason codes as a fixed list: `typing_error`, `criterion_misread`, `appeal_upheld`, `late_rule_applied_wrong`, `excused_by_order`, `item_error`, `disciplinary_order`, `batch_rollback`. No code mentions a signal. The note is a deletable `entry_note`. The page warns the author that no health or family facts belong there.
5. Approvers: each course names at least two people with the capability `approve` or a deputy with an end date. The page shows a warning when fewer exist. Who they are is an open question for the university, so they are data (mandates in `gradebook`), never names in code.
6. A request waits at most a set time (setting, first value 5 working days), then it expires with a notice to both. Record the waiting time as a metric; ADR-004 wants to revisit the rule when it is longer than one working day.
7. Freeze by item and group: the first published grade of an item in a group fixes rubric, maximum, late rule and due date for that group in a `scheme_version`. Later items and other groups stay free. A change to a frozen value needs a new version, a reason and the second person, and gives a list of students whose result would differ. It writes no grade by itself; every difference becomes a correction request that the teacher sends or drops.
8. Personal extensions are an own record that names an order or a teacher's action. They do not break the freeze.
9. Rollback: `POST /api/gradebook/v1/rollbacks/prepare` takes actor, from, to and optional course and returns the affected entries. Each gets the value before it as a new entry. A first grade without a value before it gets the state `withdrawn`, not zero. An entry that somebody else corrected later is left alone and listed for a decision. Two authorised people sign, and neither is the actor whose entries are rolled back.
10. Closing a course: state `finalized` for the chain. After it only the capability `registrar` with a second person may write.
11. The student sees `GET /api/gradebook/v1/me/grades/{item}/history`: old and new value, date, reason code as text, role of the people, never a note marked as internal. A changed grade gives the neutral notice "You have an update in Examory", without the value.
12. `gradebook verify` checks the two signatures of each correction and rollback.
13. Runbook in `runbooks.md`: a teacher account was misused. Stop the key, find the entries, prepare the rollback, two signatures, tell the students, check the ledger.

## Done when

- Changing a published grade without a second person fails in the API and with a direct call of `append` as the runtime role. Today the teacher overwrites a grade alone.
- Self-approval, approval of a changed digest, approval with an ended mandate and a second approval of the same request are refused.
- Changing maximum, rubric, late rule or due date of an item with a published grade through the API leaves every published grade and total as it was, and lists the students with a difference.
- The same item in a group without published grades can still be changed by one person.
- A test publishes 200 grades with one account, one of them is corrected by another teacher, then the period is rolled back: 199 entries get their old value or `withdrawn`, one is listed, and `verify` passes.
- After closing a course a teacher gets 403, and a registrar with a second person succeeds.
- The student page shows all steps, and a test finds no internal note in the answer.

## Do not

- No automatic change of a grade from a deadline, order, signal or new rubric.
- No shortcut for the lead or an administrator.
- No deletion or rewriting of entries as "rollback".
- The screens are T-082; one plain page for requests and approvals is enough here.
