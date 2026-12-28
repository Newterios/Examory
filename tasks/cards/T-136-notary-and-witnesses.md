# T-136 A forged or removed grade is found outside the gradebook database

Owner: Aitbek. Phase: 6. Depends on: T-043. Size: L. YouTrack: LMS-184.

## Goal

A separate service `notary` checks every ledger entry again and keeps proof outside the gradebook database, so a changed row, a missing row or a restored old backup raises an alarm. Requirements: FR-293, FR-296, FR-406.

## Read

- `documentation/security/grade-ledger.md` (entry fields, who checks the ledger, tests)
- `documentation/architecture/decisions/ADR-022-notary.md`
- `documentation/architecture/services/planned-services.md` (section notary)
- `documentation/security/privacy.md` (what may leave Kazakhstan)
- `.agents/skills/new-service/SKILL.md`

## Do

1. Create `services/notary` by the new-service skill, with its own database in the support cluster, its own signing key and its own account. Its role in the gradebook database has SELECT on ledger entries, commands and mandates and nothing else.
2. Verify each entry in order: passkey assertion over the SHA-256 of the exact command (nonce, expiry, credential known and active at that time), mandate of the teacher for this course run on that date, for a correction a different approver with a valid signature, scheme and rubric version exist, points between 0 and maximum, sequence without a gap, previous hash and hash correct.
3. Keep own copies of public keys and mandates with history. A key or mandate that appears only in the gradebook database is not trusted. Its activation needs the second person's signature.
4. Store the result `verified` or `rejected` with a reason code in the notary's own store. `gradebook` reads it. Student view, totals and exports use verified entries only; a new entry is shown as "being verified". A rejected entry stays visible to auditors.
5. Take an entry only when it is on both database nodes (T-131), otherwise a crash looks like tampering.
6. Put a salted hash of each entry into an append-only log with Tessera (POSIX driver, researched version 1.0.4). Log and hashes stay in Kazakhstan, because salted hashes of people's data can still be personal data.
7. Every minute, when there are new entries, sign a checkpoint: log name, number of entries, root hash. Send only the checkpoint to witnesses and to two RFC 3161 time-stamp services. One is the national certification centre (`tsp.pki.gov.kz` answered a test request on 28 December 2026). Verify each answer before storing it.
8. Witnesses: a small witness program that remembers the last checkpoint and signs only an extension of it. Rule m of n in configuration. The first real witness should be a unit of the university; the owner asks. Until then the state is "not yet witnessed" and grading continues.
9. Keep a full second copy of the entries in the notary's store, so a lost tail can be shown and replayed by a signed recovery procedure that two people start.
10. `GET /v1/verify/{receipt}` answers valid or not valid with a date, without name, course or grade. Receipts verify offline with a small command. A small public page without scripts asks for the receipt in three languages, and the public site links to it (FR-296). The same page checks the receipt of a hand-in (FR-406): `academics` signs it with an own key over assignment, attempt, server time and SHA-256, and the notary holds the public key.
11. Events: entry sealed, entry rejected, `security.alert`. Alarm for a rejected entry, a changed old entry, a shorter log, two different roots for one size, and no checkpoint for 5 minutes although entries wait.
12. A nightly job verifies the whole ledger from the beginning. If T-061 is merged, the hash of a closed defence sign-up list uses the same log under its own name.
13. Drills on a copy with invented data: one row changed and the chain recalculated, one row removed, an old backup restored, an entry written through the service account with a false signature. Record the time until the alarm.
14. Runbooks: lost notary key, lost witness, crash that cut the tail, false alarm.

## Done when

- The four drills run as one automated test and each raises the right alarm within 5 minutes (target). This fails today: a rewritten chain passes a check inside the same database.
- An entry with a false signature never becomes verified and never appears in a student's view or an export.
- With the notary's credentials every INSERT, UPDATE, DELETE and TRUNCATE in the gradebook database is refused.
- With gradebook's credentials nothing in the notary's store can be changed.
- A capture of outgoing traffic contains only checkpoints and time-stamp requests, no entry hash and no id.
- With all witnesses stopped, publishing continues and the state is shown; after their return the missing signatures are added.
- The report gives the time to verify one million entries (target 10 minutes) and p95 until an entry is sealed (target 60 s), with hardware and commit.
- Old checkpoints still verify after a planned key change.
- The public page says "valid" with the date for a grade receipt and for a hand-in receipt, "not valid" after one changed character, and never a name, a course or a grade.

## Do not

- Do not give the notary a way to write, repair or hide a grade.
- Do not send entries, entry hashes, reasons or names to a witness or to a bucket abroad.
- Do not use a public blockchain.
- Do not write that the ledger proves a grade is fair. It proves that history was not changed.
- Do not contact the university or outside witnesses. Prepare the text for the owner.
