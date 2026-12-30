# files: upload and download

Read this when you work on uploads, downloads or object storage.

| | |
|---|---|
| Status | in open pull request #58; storage change from MinIO to Garage in #71; not on main |
| Owner | Yerdaulet; the storage change #71 is by Aitbek |
| Code | `services/files`, gateway prefix `/api/files` |
| Data | PostgreSQL database `files`; object storage with an S3 interface |

## Endpoints

| Method and path | Role | Result |
|---|---|---|
| POST `/v1/uploads` | student | signed form for one key, exact size and type, valid 5 minutes |
| POST `/v1/uploads/{id}/complete` | student, owner | check the bytes, return file id, size and SHA-256 |
| GET `/v1/files/{id}` | student, owner | download the checked copy |
| GET `/internal/v1/files/{id}?owner_id=` | service token | data and text of a file, for `assignments` |
| PUT `/internal/v1/submissions/{id}/text` | service token | store the joined text once; other content gets 409 |

## Upload in three steps

```mermaid
sequenceDiagram
  participant B as Browser
  participant F as files
  participant S as Object storage
  B->>F: POST /v1/uploads
  F-->>B: signed form
  B->>S: file bytes
  B->>F: POST /v1/uploads/{id}/complete
  F->>S: read, check, copy to a key with the digest
  F-->>B: receipt with SHA-256
```

Accepted today: non-empty UTF-8 text up to 2 MiB, as plain text, Markdown, Python or Java. The technical specification names PDF, TXT and ZIP up to 20 MB, so this is a first part.

## Data

| Place | Content | From |
|---|---|---|
| `uploads` | owner, group, name, type, size, expiry, SHA-256, time of completion | #58 |
| `extracted_texts` | submission id and digest of the first stored text | #71 |
| `outbox` | from the [platform](platform.md) kit | #58 |
| bucket `uploads` | raw and checked copies, used only by `files` | #71 |
| bucket `submissions` | `{submission_id}/extracted.txt`, written by `files`, read by `integrity-scorer` | #58 |

## Events

Publishes `file.uploaded` on `lms.submissions`, key is the student id. Consumes nothing.

## Configuration that matters

| Variable | Meaning |
|---|---|
| `FILES_DATABASE_URL`, `FILES_KAFKA_BROKERS`, `FILES_JWKS_URL` | required connections |
| `FILES_INTERNAL_TOKEN` | shared token of the internal routes |
| `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_TLS` (#71) | storage; in #58 the names begin with `MINIO_` |
| `S3_PUBLIC_ENDPOINT` (#71) | address the browser uses; it is part of the signature |

## Known defects

- #58 uses MinIO, whose open-source project is archived and gets no fixes. Merge #71 with it.
- The Garage path of #71 has not run in CI: the Go job stops on a dependency advisory and the integration job is skipped.
- #71 conflicts with #59 in two files, see [assignments.md](assignments.md).
- Completing an upload holds a database transaction while it reads and writes the storage.
- `file.uploaded` contains the file name chosen by the student. T-021 removes it from the event.
- A teacher has no route to a student's file.
- The module pins an older `golang.org/x/net`, run `go mod tidy` after #31.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek).

## In the target (planned)

- Single presigned PUT up to 16 MiB, multipart above it, with resume.
- A new file is in quarantine. A one-use sandbox (gVisor) checks the type and builds a clean copy, previews and text. ClamAV scans in a separate pool. OCR runs only for pages without text. The original never changes.
- Another person can open a file only when its state is `ready`. A failed scanner means "waiting", never "clean".
- Downloads come from a separate domain with a short grant.
- Personal files stay in managed object storage in the Kazakhstan region. Garage serves the laptop, CI and staging. Course material without personal data may use Cloudflare R2.
- Medical documents never enter this service. They belong to `absence`, see [planned-services.md](planned-services.md).

Design: [files.md](../files.md), decision: [ADR-014](../decisions/ADR-014-files.md), data rules: [privacy.md](../../security/privacy.md).
