# integrity-scorer: text overlap between submissions

Read this when you work on finding copied text in handed-in work.

| | |
|---|---|
| Status | in open pull request #48, its two commits are also inside #50; storage names change in #71; not on main |
| Owner | Yerdaulet |
| Code | `ml/integrity_service`, Python worker without HTTP routes |
| Data | PostgreSQL database `integrity`; read access to the bucket `submissions` |

The worker finds literal overlap between two submissions and shows the matching parts. It does not decide who copied and does not find a paraphrase.

## How it works

1. It reads `submission.created` and stores the event in its own inbox.
2. It reads the text of the submission from object storage, up to 64 KiB.
3. It cuts the text into windows of 200 tokens and looks for candidates with MinHash buckets.
4. It checks each candidate exactly: Jaccard similarity of at least 0.80 and a common run of at least 50 tokens.
5. For each pair it publishes one signal, whose target is the later submission.

Two submissions of one author are not compared with each other. Short or empty texts get the state `abstained`. Code submissions get `unsupported`.

## Events

| Direction | Topic | Event |
|---|---|---|
| in | `lms.submissions` | `submission.created`, consumer group `text-integrity-v1` |
| out | `ai.risk`, key is the submission id | `risk.plagiarism` with up to 20 matching spans |

`grading` stores this signal only with #57, see [grading.md](grading.md).

## Tables

| Table | Content |
|---|---|
| `integrity_config` | digest of scope and templates |
| `integrity_docs` | event, author, state, digest of the text |
| `integrity_bands` | MinHash buckets for the search |
| `integrity_outbox` | signals and whether they were sent |

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `INTEGRITY_DATABASE_URL`, `KAFKA_BROKERS` | required | connections |
| `S3_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_TLS` (#71) | required, TLS on | read-only key; in #48 the names begin with `MINIO_` |
| `INTEGRITY_SCOPE` | `assignment` | `course` compares all tasks of a course |
| `INTEGRITY_TEMPLATES` | none | file with text the teacher gave to everybody |

## Quality today

On the evaluated subsets of the PAN corpus the pair recall was zero, so the target of hypothesis H3 is missed. The numbers and their limits are in [results-today.md](../../ml/results-today.md). Use the worker as evidence for literal copies only.

## Known defects

- The later submission is always the target, even when its author had handed in the same text earlier. A student who hands in again can look like the copier.
- Templates come from one static file. Any change of the file stops the worker until the index is built again.
- If one old text cannot be read, the new submission is tried every 5 s without a limit and without a reason.
- `files` accepts 2 MiB, this worker 64 KiB. Longer texts become `unsupported` and the teacher is not told.
- The evidence contains positions and ids, and no route shows the teacher the text.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek).

## In the target (planned)

- Two paths: fingerprints with the length of the matched run for literal copies, and search by meaning in Kazakh, Russian and English for rewritten text.
- Teacher templates and quoted sources are removed before the comparison.
- The first author in time is found over all attempts of both students.
- Code similarity is a separate detector. It removes starter code first.
- Real student text is processed only in Kazakhstan.
- Signals go to `integrity-review`. The worker has no route to `gradebook`.

See [plan.md](../../ml/plan.md), [ADR-019](../decisions/ADR-019-ml-calibrated.md) and [invariants.md](../../security/invariants.md).
