# Files

Read this when you work on uploads, checks of files, previews, downloads or storage.

## State on 28 December 2026

| Part | State |
|---|---|
| Signed upload form, 5 minutes, exact size and type; confirmation; copy under a name made from its SHA-256; receipt | in open pull request #58 |
| Garage instead of the archived MinIO | in open pull request #71 |
| Types: plain text, Markdown, Python and Java, up to 2 MiB. The specification asks for PDF, TXT and ZIP up to 20 MB | in open pull request #58 |
| Submission of 1 to 4 files with a receipt | in open pull request #59. The teacher cannot open the files yet |
| Everything else on this page | planned ([ADR-014](decisions/ADR-014-files.md)) |

## Classes

The purpose of an upload decides its class, its bucket and who may read it.

| Class | Content | Service | Place |
|---|---|---|---|
| Submission | student work, extracted text, annotations | `files` | Kazakhstan |
| Material | lectures, tasks, examples | `files` | Kazakhstan. A copy may go to Cloudflare R2 after the teacher marks it as free of personal data |
| Certificate | medical documents of an excuse | `absence`, own bucket and keys | Kazakhstan, encrypted |
| Exam evidence | recordings of an exam session | `exam`, own bucket and keys | Kazakhstan, encrypted |

`files` accepts only the purposes `submission` and `material`, and a contract test proves it. `absence` and `exam` use the same Go upload library and the same kind of sandbox with their own credentials. A material is not public by default: teachers also upload group lists and recordings with voices.

## From the device to the reader

```mermaid
flowchart LR
  D[Device] -->|1 asks| F[files]
  D -->|2 signed upload| Q[(Quarantine)]
  F -->|3 receipt| D
  Q --> W[Sandbox:<br/>type, limits, clean copy]
  W --> A[ClamAV]
  A -->|clean| S[(Final bucket)]
  S --> G[Download host]
  G -->|grant checked| R[Reader]
```

1. The client asks for an upload with purpose, target, name, type and size. `files` checks the right, the quota and the file policy, and chooses the object key.
2. The client sends the bytes straight to storage: one signed PUT up to 16 MiB, above that S3 multipart with parts of 8 MiB, four at a time. After a break it asks which parts arrived and sends the rest.
3. The client confirms. `files` copies the object to a key for which no signed URL exists, and only then returns the receipt. So nobody can replace the bytes after the receipt.
4. A River job starts. A worker reads the object and passes it to a gVisor container without network and secrets, which handles one file and is destroyed. The step computes SHA-256, compares it with the hash the client declared, checks type and limits, and makes the derivatives.
5. ClamAV scans in a separate pool, because its signatures need [3 to 4 GiB of memory](https://docs.clamav.net/Introduction.html). The pool has no secrets and restarts regularly.
6. A file is open to other people only in state `ready`. The author sees the state at any time.

The web client, `examoryctl` and agents with a file system use this one protocol. A chat assistant or the bot gives a link to the upload page. The bot does not take files, because they would be stored abroad first.

Lateness is decided by the time the server receives the hand-in in `core`. The upload must be complete by then; the duration of the scan does not count. See [assignments.md](../product/assignments.md).

## States

```mermaid
stateDiagram-v2
  [*] --> created
  created --> uploading
  uploading --> quarantined: confirmed
  uploading --> expired
  quarantined --> processing
  processing --> ready
  processing --> rejected
  processing --> failed
  failed --> processing: retry
  ready --> deleted
```

`failed` means that a tool did not work. It is never shown as clean and never as the student's fault. `rejected` has a reason: wrong type, limit, malware or different hash. A file that is rejected after the deadline keeps its receipt, the teacher is told and may allow a replacement.

## Derivatives

| Derivative | Made from | Tool |
|---|---|---|
| Clean PDF without scripts, attachments and external actions, ordered for reading page by page | PDF | pikepdf |
| PDF | office document | LibreOffice |
| First-page picture | PDF | PDFium |
| Text | PDF, office, code | text layer; OCR only for pages without text |
| Annotated PDF | clean PDF and comments | made on request |

- The original never changes. Cleaning can break signatures and forms, so the viewer says "cleaned copy", and the teacher can download the original after a warning. The download is written to the audit log.
- Comments are records with a page and a position, tied to the hash of the clean copy. They have no field for points.
- Text for the similarity check goes to `integrity-scorer` through an audited endpoint, never through a storage key.
- OCR for Kazakh is not chosen. It needs our own test set in three languages, see [plan.md](../ml/plan.md).

## Reading a file

- Files live on a separate registered domain, so an uploaded page cannot act as Examory.
- `files` issues a grant for one person, one file and one purpose. It lives 5 minutes (target). The viewer renews it, and each renewal checks the right again, so long reading and range requests work.
- Teachers of the run, the author and team members of a joint submission may read a submission. Material has a release time, checked with every grant.
- Personal files are sent with `Cache-Control: private, no-store` and never enter a CDN.

## Limits

| Limit | Value | Source |
|---|---|---|
| Size and types per assignment | set by the teacher inside the university maximum | file policy, stored with the submission |
| Archive | 500 MiB unpacked, 2,000 entries, ratio 100, no archive inside an archive | design value |
| Life of an upload URL | 10 minutes | design value |
| Unfinished multipart upload | removed after 24 hours | design value |
| S3 multipart | 10,000 parts of 5 MiB to 5 GiB | [AWS](https://docs.aws.amazon.com/AmazonS3/latest/userguide/qfacts.html) |
| Request through Cloudflare Free or Pro | 100 MB, one reason to upload straight to storage | [Cloudflare](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/) |
| ClamAV | skips files above the set size, 100 MB by default. The alert for this must be on | [sample configuration](https://github.com/Cisco-Talos/clamav/blob/main/etc/clamd.conf.sample) |
| Yandex Cloud account | 1,024 GB and 25 buckets until raised | [limits](https://github.com/yandex-cloud/docs/blob/master/md-docs/storage/concepts/limits.md) |

## Storage

- Production: managed object storage in the Kazakhstan region of Yandex Cloud, if the university accepts it. If the university offers three or more hosts, Ceph is the alternative. Laptop, CI and staging use Garage, which has [no versions and no object lock](https://garagehq.deuxfleurs.fr/documentation/reference-manual/s3-compatibility/).
- Services see one Go interface. One test suite runs against Garage on every pull request and against a real production bucket every night, because the stores differ. Example: the documentation of Yandex lists no signed SHA-256 for uploads. That is why step 3 copies the object and step 4 computes the hash again.
- The quarantine bucket keeps no versions and is emptied after one day. The worker encrypts submissions with a key of their own and writes them to the final bucket. Destroying the key deletes the file. The keys are kept outside the long database backup, see [data.md](data.md).
- Object names are random. PostgreSQL holds the record and decides which copy is valid.
- Equal files are stored once only for material of one course. For student work there is no such saving, and nobody is told that a file already exists: [a known hash must not open a file](https://eprint.iacr.org/2011/207).
- R2 for material is an addition for later, see the triggers in [overview.md](overview.md).

## Cost

Own calculation for 1 TB stored and 3 TB read in a month, prices of December 2026, without request fees. Personal files may use only the last two rows.

| Store | Per month | Source |
|---|---|---|
| AWS S3, Frankfurt | 285.50 USD, of it 261 for traffic | [storage](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AmazonS3/current/eu-central-1/index.json), [traffic](https://pricing.us-east-1.amazonaws.com/offers/v1.0/aws/AWSDataTransfer/current/eu-central-1/index.json) |
| Cloudflare R2 | 18.50 USD at the price from 2027 | [R2](https://developers.cloudflare.com/r2/pricing/) |
| Backblaze B2 | 6.95 USD | [B2](https://www.backblaze.com/cloud-storage/pricing) |
| Yandex Cloud, Kazakhstan | not known. An example in the documentation, on a price page of another region, uses 11.88 KZT per GB. That would be about 11,900 KZT for storage alone | [example](https://github.com/yandex-cloud/docs/blob/master/md-docs/storage/pricing.md) |
| Own hosts | not known | depends on the university |

## Load and outage

- Estimate for a deadline: 3,000 files of 10 MB are 30 GB. The bytes go to storage, services handle only the grants.
- Targets for receipt, processing time and a deadline rush are in [performance.md](../engineering/performance.md).
- Jobs have an order: work for a defence today, other submissions, material, OCR.
- If storage or the scanner is down at a deadline, the receipt stays valid or the teacher extends the deadline for everybody. Files wait and are not passed as clean.

## Checks

Script in a PDF, HTML opened by a direct link, an archive bomb, the id of another person's file, a grant after leaving the group, a changed upload after the receipt, a stopped scanner, a restored old backup. Each case is a test. Threats: [threat-model.md](../security/threat-model.md).

## Open questions

Who signs the storage contract and at what price. How long certificates are kept. Which sizes courses need, above all for video, which has no design yet. Whether there is a GPU in Kazakhstan for OCR; without one the CPU model is used.
