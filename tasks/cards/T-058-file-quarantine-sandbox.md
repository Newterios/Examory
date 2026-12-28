# T-058 No uploaded file can be opened before a sandboxed check says it is safe

Owner: Yerdaulet. Phase: 2. Depends on: T-057. Size: L. YouTrack: LMS-108.

## Goal

Every file waits in quarantine until a one-use container without a network and a virus scanner have checked it. The author sees the state the whole time, and nobody else can open the file before it is ready.

## Read

- `documentation/architecture/files.md`, sections "States", "Limits" and "Load and outage"
- `documentation/architecture/decisions/ADR-014-files.md`
- `documentation/architecture/decisions/ADR-018-jobs-and-long-processes.md`
- `documentation/security/threat-model.md`

## Do

1. Requirements: FR-227 and FR-230 to FR-232 in `documentation/product/requirements/files.md`. Add tables in `services/files`: `file` (owner, purpose, detected type, size, hash, state, reject reason) and `scan_result` (engine, engine and signature version, verdict `clean`, `malicious`, `limit_exceeded` or `error`).
2. States: `quarantined`, `processing`, `ready`, `rejected`, `failed`, `deleted`. `failed` means that a tool did not work: it can be retried and is never shown as clean or as the fault of the student. Only `ready` can be read by another person; check this in the query, not in the handler alone.
3. Insert the River job in the transaction that completes the upload. Jobs are unique per file and step, so a repeat creates nothing twice.
4. Create `services/platform/sandbox`: a runner interface with one implementation on gVisor (`runsc`). One container per file, with an input and an output folder, no network, no credentials, read-only root, and limits for CPU, memory, processes, time and output size. The supervisor checks every output again outside the container. A development mode with a plain container exists for a Mac and is refused when `APP_ENV=production`.
5. Put the worker in its own program `services/files/cmd/files-worker`. The worker talks to the store; the container never sees the store or its keys.
6. Check the type by extension, signature and structure, with Magika as a second opinion. A program renamed to `.pdf` is refused. Polyglot files are refused.
7. Archives: read the central directory first, then count the real output. Design values: 500 MiB unpacked, 2,000 entries, ratio 100, no archive inside an archive. Ignore paths from the archive, refuse symlinks and names with `..`.
8. Documents and pictures: limits for pages, objects, pixels and decoded memory, so a small file cannot use all memory.
9. Run ClamAV as a separate scanner pool without secrets, reached by a local socket and restarted regularly. Its signatures need 3 to 4 GiB of memory, so it does not fit into the one-use container. Set `AlertExceedsMax yes` and keep our own limits below its limits. A stopped scanner leaves files in `processing`.
10. Open the types of the requirements page after their checks exist: PDF, DOCX, PPTX, XLSX, PNG, JPEG, WebP, TXT, MD, CSV, source files, ZIP. The policy of the assignment still decides.
11. Queues by order: work for a defence today, other submissions, material, OCR. Add an internal route with which `core` raises the priority of listed files; T-060 and T-062 will call it. Reserve workers for the first two queues.
12. A file that is rejected after the deadline keeps its receipt. The student and the teacher are told at once. The teacher may allow a replacement with its own time limit, and may ask an administrator to look at a false positive; both are recorded.
13. Publish `file.ready` and `file.rejected` on `lms.files` with ids, type, size and state. Add `GET /files/{id}` with state and reason, and server-sent events that name the file and state only. Reason texts exist in Kazakh, Russian and English.
14. Record in `documentation/engineering/performance.md`: files per minute per worker, longest wait, number of workers for the deadline estimate of 3,000 files.

## Done when

- The harmless EICAR test file, a renamed program, an archive over each limit, a nested archive, a symlink and a `../` name are all `rejected` within the time limit. It fails today, because no check of this kind exists.
- A test program inside the container cannot reach the network, the host files or the store.
- With the scanner stopped, a file stays in `processing` and a teacher gets 404; after the restart it becomes `ready`.
- Killing the worker at each step loses no file and creates no second result.
- A hanging parser is killed at its limit and the file ends as `failed`, then the retry works.
- A burst of 1,000 files leaves no lost receipt, and a file with defence priority passes the others.
- The original bytes have the same SHA-256 before and after.
- The production build refuses to start with the development runner.

## Do not

- No clean copies, previews, text or OCR: T-067. No certificates in `files`: T-059.
- The key per file and deletion by key belong to T-138; keep the write to the final bucket in one function, so that it can be added there.
- Never send a student file to an outside scanner, and never publish a hostile sample in the repository.
