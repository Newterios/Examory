# ADR-014: Files

Read this when you work on upload, storage, processing, preview or download of files.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: partly in open pull requests. #58 adds the service `files` for text files up to 2 MiB; #71 replaces MinIO with Garage. The rest is planned.

## Context

The specification names PDF, TXT and ZIP up to 20 MB. A PDF from a student is untrusted input, and 2026 brought serious flaws in the common PDF and office parsers. The approved storage, MinIO, was archived on 25 April 2026. A receipt must prove what was handed in and when.

## Decision

- Files go straight from the client to S3 storage with presigned URLs: a single PUT up to 16 MiB, multipart above. Services do not carry file bytes on upload.
- SHA-256 identifies the content. The worker computes it from the stored bytes; the hash from the client counts only as declared.
- A new file is in quarantine. Processing runs in a sandbox that is used once (gVisor, no network, no credentials): type check, cleaning and linearising of PDF, preview, OCR only for pages without text. ClamAV runs as a separate isolated scanner.
- The original is never changed. People normally read the cleaned copy.
- Downloads use a separate domain, so an uploaded file never runs beside the application.

| Data | Storage |
|---|---|
| Submissions and other personal files | managed object storage in the Kazakhstan region |
| Certificates | own storage and key of the service `absence` |
| Laptop, CI, staging | Garage |
| Course material without personal data | may use Cloudflare R2 |

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Upload through a Go service, or the tus protocol | Bytes pass through our server and its disk |
| Garage as the only production store | No versioning and no object lock |
| Ceph on own hosts | The choice if the university gives three or more hosts; a cluster to operate until then |
| R2 for everything | No Kazakhstan location |
| Plain containers for parsers | They share the kernel of the host |
| Turning every PDF into images | Loses text and accessibility. In a local measurement six page images were two to three times larger than the PDF |
| Checking files with an outside service | Student files would leave the project |

## Consequences

- The student gets the receipt before the scan ends. A late or failed scan never makes work late.
- The time of the submit action decides about lateness, and the upload time is shown beside it.
- Stores differ in checksums and conditional writes. The documentation of the chosen provider does not list signed SHA-256 for uploads. One test suite must run against the real store as well as Garage.
- gVisor had a [published escape](https://xint.io/blog/4-vulnerabilities-that-enabled-a-gvisor-escape) in December 2026. The runner is an interface, so a microVM can replace it. The hosts are patched and hold no secrets.
- Material goes to R2 only after the teacher marks it as free of personal data.
- Garage in tests and another product in production can hide faults.

## When to revisit

When the university offers hosts, when the provider's price or terms are known in writing, or when a second gVisor escape appears.

Related: [files.md](../files.md), [privacy.md](../../security/privacy.md).
