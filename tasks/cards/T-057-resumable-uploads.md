# T-057 Large files upload in parts and resume after a lost connection

Owner: Aitbek. Phase: 2. Depends on: T-021, T-031. Size: L. YouTrack: LMS-107.

## Goal

The web client, the CLI and local agents use one upload protocol. A lost connection repeats at most one part per stream, and the receipt proves what was stored and when. Requirements: FR-226, FR-234.

## Read

- `documentation/architecture/files.md`
- `documentation/architecture/services/files.md`
- `documentation/architecture/decisions/ADR-014-files.md`
- `documentation/engineering/performance.md`

## Do

1. Create `services/platform/blobstore`: a Go interface for signed PUT, multipart (create, sign part, list parts, complete, abort), range read, copy, conditional write and delete. Implement it with `minio-go`. `services/files` uses only this interface. T-059 reuses it with own credentials.
2. Write a conformance suite against the interface: signed length, changed key, changed or extra `x-amz-*` header, expiry, range, abort, checksum support, conditional write. It prints a table of what the store supports. Run it in CI on Garage; other stores are chosen by environment variables, so a nightly run can use a production bucket later. The service refuses to start when a capability it needs is missing.
3. The documentation of the planned store in Kazakhstan lists no signed SHA-256 for uploads. So the protocol never relies on the store to check the hash.
4. Tables in `services/files`: `upload_intent` (owner, purpose, target, policy version, name, declared type, size and hash, object key, multipart id, state, `begun_at`, `completed_at`, expiry) and versioned `file_policy` (types, largest size, number of files, archive allowed). States: `created`, `uploading`, `completed`, `expired`, `aborted`.
5. Accept only the purposes `submission` and `material`. `certificate` and `evidence` are refused; a contract test proves it. The purpose is also checked against the role: a student uploads submissions, a teacher materials of an own run.
6. Endpoints under `/api/files/v1`:
   - `POST /uploads` with purpose, target, name, type, size and hash: checks right, policy and quota, reserves the quota, returns mode and signed addresses. Needs `Idempotency-Key`.
   - `POST /uploads/{id}/parts` signs at most 100 parts per call.
   - `GET /uploads/{id}` returns the state and the parts that arrived.
   - `POST /uploads/{id}/complete` returns the receipt; a repeat returns the same one.
   - `DELETE /uploads/{id}` aborts.
7. Single PUT up to 16 MiB. Above that multipart with parts of 8 MiB, four at a time. An upload address lives 10 minutes and can be signed again. Unfinished uploads are removed after 24 hours by a River job, which also frees the quota.
8. Complete: check size and parts, copy the object to a key for which no address was ever signed, and only then answer. This closes the window in which the bytes could be replaced after the receipt. No database transaction stays open during a call to the store.
9. The receipt holds file id, name, size, `received_at` from the server clock, the declared hash and the state. A River job reads the stored bytes, computes SHA-256 and sets the verified hash. A mismatch gives `rejected` with the reason "different hash".
10. Names stay in `files` and never appear in object keys, events or logs. Object keys are random.
11. `core` decides lateness by the time of the hand-in action. All referenced uploads must be complete by then. The scan time does not count.
12. Keep `POST /v1/uploads` of #58 working beside the new form until the web client (T-078) has moved. Give the new form its own path or media type and write the choice into the OpenAPI file.
13. Add a small TypeScript client in `web/` for upload, pause and resume with tests, without a screen. Set CORS and `connect-src` for the store address.

## Done when

- A 200 MiB file survives a killed connection through a network proxy, and the bytes sent again are at most one part per stream. It fails today: #58 accepts one form up to 2 MiB.
- The suite passes on Garage in CI and its capability table is in the test output.
- Twenty parallel intents cannot pass the quota of a student.
- `complete` called twice returns the same receipt; after it a PUT to the old address does not change the bytes that are served.
- A file whose stored bytes differ from the declared hash ends as `rejected`.
- `purpose=certificate` and `purpose=evidence` answer 422 for every role.
- An intent of another user answers 404 on every route.
- `make check`, `make infra && make integration` and the web tests pass.

## Do not

- No new file types yet: PDF, office files and archives open with T-058. No previews or downloads by teachers: T-067.
- Do not send file bytes through a Go service on upload, and do not add tus or a cloud virus service.
- Do not tell a client that an equal file already exists.
