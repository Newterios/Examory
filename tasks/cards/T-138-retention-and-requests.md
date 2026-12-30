# T-138 Expired data disappears everywhere and a person can ask for the own data

Owner: Yerdaulet. Phase: 6. Depends on: T-059, T-067, T-101, T-110, T-144. Size: L. YouTrack: LMS-189.

## Goal

Each class of data ends on its date in every store and stays gone after a restore. A person can get a copy of the own data, have it corrected and ask for deletion. Requirements: FR-67, FR-252.

## Read

- `documentation/security/privacy.md` (terms, requests, legal deadlines)
- `documentation/architecture/data.md` (sections Deletion and Backup)
- `documentation/architecture/files.md` (keys per file)
- `docs/02_requirements/technical_specification.md` (section 6.2, NFR-10)
- `documentation/security/grade-ledger.md` (what an entry contains)
- `documentation/architecture/decisions/ADR-018-jobs-and-long-processes.md`

## Do

1. Write one retention file as data: class, owner service, table or topic or bucket, start of the term (end of course, end of exam, end of study), length, action. Values come from the specification: 7 days for exam recordings and agent signals, 180 days after the course for risk signals and learning events, 1 year after the course for work, grades, consent and audit, 30 more days for backups. All are proposals until the university approves them.
2. CI fails when a table, topic or bucket has no entry in this file.
3. Each owner service runs its own River job from this file. No service deletes in the database of another. Work in small batches, repeatable, with a dry run that prints counts.
4. Before a delete the job writes a deletion record: subject reference, class, reason, time, no content. The list of records lives with the backups of T-144 and is applied again after every restore.
5. Files: each personal file has its own data key. Expiry destroys the wrapped key first, then objects, previews and extracted text. Wrapped keys are kept in a separate store that is not part of the long database backup, otherwise an old backup opens the file again.
6. Kafka: no topic keeps data longer than the shortest term inside it. `client.*` and `exam.agent_signal` go to `lms.exam_telemetry` with 7 days. `lms.quizzes` and `ai.risk` go from 365 days to a value that the specification allows. This is a contract change with review of all three members.
7. ClickHouse: age rule per table plus deletion by person on request, then a check that merges are finished. Search: remove rows in the same job. Projections and read models are rebuilt or cleaned.
8. Telegram and AI client links: delete on unlink, at the end of study, or after 180 days without use (proposal), with chat id, delivery history and the consent state. Browser logs of attempts end by their own rule in T-086.
9. Ledger: entries stay because the chain needs them. Delete the link between person and random reference and the separate free-text reasons. `notary` must still verify the chain. Mark this as open until a lawyer confirms that it is enough.
10. Hold for an appeal: owner, reason, scope, end date, all required. It covers named records only, is audited, warns before its end and ends by itself.
11. Profile page with an export of the own data (JSON and files, made by a job, download for a short time after a fresh sign-in), correction request, deletion request and objection to automated processing. Export contains no signal that was not released, no data of others and no internal notes.
12. Requests get a due date in working days from the academic calendar: 1 day for a proved correction, 3 days for an objection. A named person answers. The term for a copy is open and has to come from the lawyer.

## Done when

- With a moved test clock, expired records of every class are gone from PostgreSQL, objects, ClickHouse, search and Telegram links within 24 hours (NFR-10). This fails today: no branch deletes expired learning data.
- An old backup is restored, deletion records are applied, and the deleted student is not found by id, name or marker word. The deleted file cannot be opened with the raw backup either.
- A record under a hold survives its date, the hold without owner, reason or end date is refused, and the record goes when the hold ends.
- After the link to a person is removed the notary verifies the whole chain without an error.
- The export of student A contains no marker word of student B and no open signal.
- Running every job twice changes nothing the second time. A job stopped in the middle continues correctly.
- A new table without a retention entry fails CI.

## Do not

- Do not delete or change ledger entries, and do not call them anonymous.
- Do not delete by hand in production databases.
- Do not run the jobs on real data before the university approves the terms.
- Do not extend a term for all because of one appeal.
- Do not add Temporal. ADR 018 keeps River and events.
