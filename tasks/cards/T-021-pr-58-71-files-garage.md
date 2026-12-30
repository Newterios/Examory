# T-021 #58 and #71: file uploads run on Garage, MinIO is gone

Owner: Aitbek. Phase: 0. Depends on: T-014. Size: L. YouTrack: LMS-70 (related: LMS-41).

## Goal

Uploads work on a maintained object store, and the archived MinIO image never reaches `main` with the files service. A slow store cannot block the database pool, uploads have limits, and CI runs the whole upload path.

## Read

- `services/files/internal/service/http.go`, `services/files/internal/service/service_integration_test.go`
- `deploy/garage/initialize.sh` (branch of #71)
- `docker-compose.yml`, `.github/workflows/ci.yml`
- `documentation/architecture/services/files.md`
- `documentation/security/private/T-021.md` (local file, ask Aitbek when it is missing)

## Do

1. #71 is branch `fix/garage-storage`, its base is `E-21-file-uploads` (#58). First merge `origin/main` into #58, then #58 into #71.
2. Build: in `services/files/go.mod` (and `services/courses/go.mod` if still old) set `golang.org/x/net` v0.64.0 and `golang.org/x/crypto` v0.60.0, run `go mod tidy`, set Go 1.26.12 in the Dockerfile. #71 is red in CI because of this, and its integration job was skipped, so the Garage path has never run there.
3. Merge #71 into #58 when it is green. #58 goes to `main` only with #71 inside, as one step. After that no file in the repository starts MinIO: check Compose, `deploy/minio/`, `.env.example`, `scripts/dev-env.sh` and the integrity worker, which now uses `S3_*` names. The text form `minio://` in `text_ref` is part of the event contract and stays.
4. Transaction during storage calls, `complete` in `http.go`. It holds a row lock and one of 10 connections while it reads and writes the store.
   - Read the row without a lock. If `sha256` is set, return the stored answer. Check the expiry.
   - Read, check size and UTF-8, compute the digest, write `blobs/{id}/{sha256}`.
   - Short transaction: `UPDATE uploads SET sha256=$2, completed_at=$3 WHERE id=$1 AND sha256 IS NULL`, plus the outbox row `file.uploaded`. If no row changed, another request won: return its stored result and delete the own blob if the digest differs.
5. The same defect in `putTextOnce`. New migration `0003_text_stored_at.sql` adds `stored_at` to `extracted_texts`. Commit the row with the digest first, then write the object, then set `stored_at`. The first digest wins, other content gets 409 and writes nothing. A repeat with the same digest writes the object again, so a crash between the steps heals.
6. Limits in `begin`: a student has a limit on open grants and on daily volume. Above it the answer is 429 with `Retry-After`. Values, counting and tests are in the private note.
7. Clean-up of staging objects and of grants that were never completed, as described in the private note.
8. Error answers: `c.Status(503)` without a body becomes `httpx.Fail` with a code, so the web client can show a message.
9. Own nginx zone for `/api/files/v1/`. Today it shares `auth_api` with login refresh.
10. CI: start Garage, run `TestUploadsInPostgresAndObjectStorage`, build the image `files`, start it with `--wait`, and run one upload through the gateway: grant, form post, complete, download, equal digest.
11. Contract: remove `name` from the event `file.uploaded`. Its payload in `complete` is `submissionfile.Ref`; send a type with only `file_id`, `size` and `sha256`. Remove the field from properties and required in `file.uploaded.v1.schema.json` and from `events.md`. The answers of the API keep the name. The event was never released, so the version stays 1. Get three approvals.
12. Tell the team to run `make dev-env` after the merge. Files in an old MinIO volume are not moved.

## Done when

- `git grep -il minio -- docker-compose.yml deploy scripts .github` prints nothing. On #58 today it prints several files.
- The Garage step of CI is green, and the job is no longer skipped.
- Test with a store fake that waits 2 s: 12 parallel `complete` calls, and a plain `GET /v1/files/{id}` still answers in under 200 ms.
- Two parallel `complete` calls for one id give one `file.uploaded` event and the same digest in both answers.
- Two parallel texts with different content for one submission: one 204, one 409, and the stored object belongs to the 204.
- The limit and clean-up tests of the private note pass.
- An event `file.uploaded` made by the real producer has no field `name` and passes the schema.
- The key of the integrity worker can read `submissions` and gets a refusal for `uploads` and for any write.
- #58 with #71 inside is merged after the owner's yes.

## Do not

- Do not deploy or show a build that contains the MinIO image, also not for a test with students.
- No PDF, ZIP, antivirus or presigned PUT here. Those are T-057 and T-058.
- No teacher download in this service. The teacher route is in T-022.
- Do not change the conflict files of #59 beyond what this branch needs. T-022 resolves them.
