# T-042 Published grades form an append-only hash-chained ledger

Owner: Aitbek. Phase: 1. Depends on: T-035. Size: L. YouTrack: LMS-91.

## Goal

Every published grade is one entry in an append-only ledger with a hash chain. The entry keeps the inputs it was made from, nobody with a service account can change or delete it, and one command finds a row that was changed by other means. Requirements: FR-292.

## Read

- `documentation/security/grade-ledger.md` (the code paths below move to `services/gradebook` with T-035)
- `documentation/architecture/decisions/ADR-004-grade-ledger.md`
- `documentation/security/privacy.md` (what may stay in a ledger)
- `services/grading/internal/app/grades.go`
- `services/grading/internal/adapters/postgres/migrations/0002_grades.sql`

## Do

1. All work is in `services/gradebook` (from T-035). New tables:
   - `mandate`: teacher, course, optional group, capability (`grade`, `approve`, `registrar`), valid from and to, source. Filled from the teachers of a course in `core`, by a job that records each change;
   - `scheme_version`: course, version, items, maximum, weights, rubric reference, late rule, defence needed, hash. Until T-053 it holds one simple version per quiz with its maximum;
   - `command`: id, kind, actor, exact bytes, SHA-256, assurance (`imported`, `session`, later `passkey`), received at;
   - `grade_entry`: chain id, `seq`, command id, `student_ref`, item type and id, points and maximum as integers, scheme version, rubric version, due date, late rule, `supersedes`, reason code, recorded at, salt, previous hash, hash;
   - `chain_head`: chain id, last `seq`, last hash;
   - `entry_note`: free text for the student or a reason, deletable. The entry holds only its keyed hash.
2. The chain id is the course id today. Runs come with T-051, which then opens one chain per run. Old chains are never rewritten.
3. Points are integers of the smallest unit: 1 point is 100 units. The present `grade` is `double precision`. A value with more than two decimals is listed by the import and stops it; it is never rounded in silence.
4. `student_ref` is the random id of `people.person` (T-037). If T-037 is not merged, create the mapping in a table of its own and hand it over later. No name, e-mail or person id stands in an entry.
5. The only way to write is the database function `ledger.append(...)`, `SECURITY DEFINER` with a fixed `search_path`, `EXECUTE` revoked from PUBLIC. It locks `chain_head`, checks the mandate for today, `0 <= points <= maximum`, that `supersedes` is the latest entry of this student and item, and calculates `seq` and hash itself. The runtime role has EXECUTE and SELECT, no INSERT.
6. Define the hashed bytes exactly: JSON by RFC 8785, field order, time format, how empty values look. Put test vectors with expected hashes into `services/gradebook/testdata/ledger/`. T-043 and the notary of T-136 use the same files.
7. Reads come from projections: current grade per student and item, history, totals per component. They can be deleted and built again from the entries. No read calculates from `scheme_version` of today; it uses the version in the entry.
8. The present route `PUT /api/gradebook/v1/attempts/{id}/grade` writes through the ledger with assurance `session`. If phase 0 left it without `If-Match`, add it. `grade.assigned` goes out in the same transaction, one per entry, with `student_id` and `revision`.
9. Import `grade_revisions`: each old revision becomes an entry with assurance `imported`, in the old order, with its old time in a field of its own. Compare the number of revisions, the latest value per attempt and the sum per course. A second run changes nothing. The old table stays read-only for one release.
10. Command `gradebook verify`: walks each chain, recalculates hashes, checks gaps, order, bounds, mandate at the time, command hash and projections. Output: course, `seq` and what differs. Exit code 1 on a difference. Run it nightly and as a metric.
11. State the limit in the README: a database superuser can rewrite a row and all hashes after it, and the local check then passes. T-136 finds this with checkpoints held elsewhere.
12. Later events never recalculate an entry. A changed deadline, rubric or order creates a proposal; that is T-055 and T-063.

## Done when

- As the runtime role, INSERT, UPDATE, DELETE and TRUNCATE on `grade_entry`, `command` and `chain_head` fail, and `append` works. Today the service writes `grade_revisions` directly.
- A property test with parallel writers, repeated keys and random corrections gives chains without gaps, and every total equals a simple calculation from the entries.
- Changing one value of one old row in a copy of the database makes `verify` fail and name the course and `seq`.
- The Go code, the SQL function and the test vectors give the same hash.
- Projections built again from zero are equal to the live ones.
- Old and new totals match after the import, and a value with three decimals stops it with a clear list.
- An entry made without a mandate, over the maximum, or with a wrong `supersedes` is refused by the database.
- `verify` of 100,000 entries and `append` under 200 commands per second are measured and recorded with hardware. The target for `append` is p99 at most 20 ms.

## Do not

- No passkey or approval flow here. No notary and no outside checkpoint.
- No column, reason code or field that refers to a signal, and no medical word.
- No free text in the hashed bytes.
- No deletion of entries, also not for tests on a shared database.
