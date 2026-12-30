# T-059 The dean's office decides an excuse and issues an order, certificates stay locked away

Owner: Yerdaulet. Phase: 2. Depends on: T-041, T-047, T-051, T-058. Size: L. YouTrack: LMS-109.

## Goal

A student uploads one document once. An assigned officer decides and issues an order with a number, and no teacher, administrator or other service ever gets the document or the reason.

## Read

- `documentation/product/excused-absence.md`
- `documentation/architecture/services/planned-services.md`, section "absence"
- `documentation/security/privacy.md`
- `documentation/security/access.md`
- `documentation/architecture/files.md`, section "Classes"

## Do

1. Create `services/absence` with `.agents/skills/new-service/SKILL.md`: own database, roles, bucket, keys and Kafka identity. Requirements: FR-138 to FR-150, FR-158 and FR-160 in `documentation/product/requirements/attendance.md`.
2. Tables: `request` (student, dates or hours or lessons, type of reason, state, assigned officer), `message` (question and answer), `document` (request, object key, wrapped data key, verified hash, `delete_after`), `document_access` (officer, time, purpose; append-only), `excuse_order` (number, date, signer, covered days, time range or lessons, `revokes`), `consent` (text version, time).
3. States: `draft`, `submitted`, `in_review`, `needs_info`, `withdrawn`, `rejected`, `accepted`, `order_issued`, `order_revoked`. Guard them with one Go function and a trigger on INSERT and UPDATE; a row inserted directly as `order_issued` must fail. Only `order_issued` has an effect outside.
4. An order is never edited. A revocation is a new order that names the old one. An order can hold several accepted requests; each student sees the own line only.
5. Rules: the officer cannot be the student of the request; a rejection needs a reason; a request may be late, shows how late it is and the officer decides; the term is a setting. After a rejection the student may object, and a different officer answers within three working days (list of overdue objections).
6. Before sending, show the lessons and deadlines that the dates cover. Ask `core` over its API; if it does not answer, the request can still be sent.
7. Documents: PDF, JPEG and PNG. Reuse `services/platform/blobstore` and `services/platform/sandbox` with own credentials. The upload address is a host without a proxy abroad (setting; the route class comes from the route file of T-045). Encrypt each object with its own key (`minio/sio`), wrap the key, and store wrapped keys apart from the long database backup. Put the wrapper in `services/platform/objectcrypt`, T-138 will reuse it.
8. A separate consent for medical data is needed at upload, with the text version of T-047. The switch of T-047 keeps the service on synthetic data until the legal answers are recorded.
9. Opening a document needs: assigned officer, fresh passkey check, stated purpose. Write the access row first; if it cannot be stored, the document stays closed. Show the officer and the time on the page image.
10. Duplicate notice: the officer enters number, issuer and dates of the certificate. Store a keyed HMAC of the normalised fields and compare it. The file hash is useless here, because a second photo differs. The notice shows no data of the other student and rejects nothing.
11. Order fields: number, date and signer. Who signs and which signature format is needed is an open question for the university, so keep an optional field for the signature bytes over the exact order file and do not claim that it was checked.
12. Events on `lms.absence`, key student id: `absence.excused` and `absence.excuse_revoked` with event id, order id, number, date, student and covered time. The schema refuses extra fields. Add a snapshot endpoint for active orders. No reason, document id or type of reason.
13. A River job deletes documents after the set period: destroy the key, then the object, and keep the order. Holds need owner, reason and end date.
14. Notices say only "You have an update in Examory". `mcp-student` gets one read route for state and dates; CLI and bot get none.

## Done when

- The whole path from upload to order works through the API with synthetic data. It fails today, because the service does not exist.
- Tokens of a teacher, assistant, administrator, other officer, MCP, bot, CLI and analytics get 404 for the document and the reason.
- Marker words from a test document appear in no event, log, trace, notice or answer to a teacher.
- A photo of the same certificate with another file hash gives the duplicate notice after the officer enters the fields.
- An officer who is the student of the request gets 403; a rejection without a reason gets 422.
- With an old sign-in or without a purpose the document does not open, and each opening has one access row.
- After the purge date the file cannot be decrypted, also after a restore of an older database copy, and the order is still readable.
- The bucket and the database of `absence` refuse the credentials of `files` and `core`.

## Do not

- No effects on attendance, deadlines or defences here: T-063. No screens: T-079.
- No automatic check in a state source and no automatic decision.
- Never put a real certificate into tests, issues or the repository.
