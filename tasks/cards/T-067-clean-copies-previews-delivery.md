# T-067 Files open fast as clean copies from a separate host

Owner: Yerdaulet. Phase: 2. Depends on: T-045, T-058. Size: L. YouTrack: LMS-117.

## Goal

A teacher or student opens a document in the browser within a second or two, from a host that has no Examory session. The page shown is a cleaned copy, and the untouched original stays available to the teacher.

## Read

- `documentation/architecture/files.md`, sections "Derivatives" and "Reading a file"
- `documentation/architecture/decisions/ADR-014-files.md`
- `documentation/architecture/decisions/ADR-020-public-and-app-hosts.md`
- `documentation/ml/plan.md`
- `documentation/operations/edge.md`

## Do

1. Requirements: FR-233, FR-236 to FR-238, FR-241 and FR-247 to FR-250 in `documentation/product/requirements/files.md`. All tools run in the sandbox of T-058, one container per file, and their output is checked outside.
2. Table `derivative`: file, kind `clean_pdf`, `thumb`, `text` or `ocr_text`, page, tool versions, SHA-256 of the source and of the result, object key. A derivative can be built again; the original is never written.
3. PDF: clean with pikepdf (bundled qpdf 12.4.4 or newer) and linearise. Remove scripts, attachments, external actions and multimedia. Set memory and stream limits by hand. Check the versions again when doing the task.
4. Office files: LibreOffice headless to PDF, without Java, with a new profile per file, then the PDF step. Pictures: decode, limit pixels, write a new file. Text and code: served as text.
5. Thumbnail of the first page and the page count with PDFium. Page pictures only for heavy scans.
6. Text: take the text layer first. Pages without text go to a Tesseract baseline with Kazakh, Russian and English data in the lowest queue. Mark this text as machine-read, with language and tool version. The choice of the final OCR model needs our own test set and is not part of this task.
7. A password-protected, damaged or signed PDF: do not fail silently. State `ready` with a note "no clean copy", or `rejected` when it cannot be opened, with a text for the student. Cleaning can break signatures and forms, so the answer carries `cleaned: true`.
8. `POST /api/files/v1/files/{id}/grants` with derivative and purpose returns a grant for one person, one file and one purpose, for at most 5 minutes. The viewer renews it, and each renewal checks the right again. This keeps range requests of a long reading alive; a fixed link of 60 seconds broke them in the review of the edge design.
9. Rights come from `core` through OpenFGA: the author, confirmed team members, teachers of the group. Materials check `visible_from` at each grant. Foreign and unready files answer 404.
10. Download host: a separate registrable domain from the route file of T-045, served by its own process `services/files/cmd/files-download`. It accepts a grant and nothing else, sets no cookie and knows no Examory session. It supports `Range`, `ETag` and 304.
11. Headers: `Content-Security-Policy: sandbox; default-src 'none'`, `X-Content-Type-Options: nosniff`, `Cache-Control: private, no-store`, `Referrer-Policy: no-referrer`. Inline display only for clean PDF, pictures and text; everything else is an attachment.
12. The teacher can download the original after a warning. It is always an attachment and needs its own purpose. Each download writes an audit row with actor, file, purpose, time and result, without the grant.
13. Give `integrity-scorer` extracted text through an audited internal route with its own identity. It gets no storage key. This replaces its direct read of `{submission_id}/extracted.txt`; keep the old path until the scorer has moved.
14. Personal files never go to a CDN. Copying material to public storage is not part of this task.
15. Collect a corpus of public test documents by script, with licences listed, outside the repository.

## Done when

- A teacher opens a PDF of a student of the own group on the download host. It fails today: only the owner can read a file.
- A PDF with a script, an attachment and an external action has none of them in the clean copy, and the original has the same SHA-256 as at upload.
- An uploaded HTML or SVG file opened by a direct link runs no script and sees no cookie.
- A student removed from the group gets 404 at the next renewal, at most 5 minutes later.
- A 200 MB PDF is read with a pause of 10 minutes over a slow connection without an error.
- A material one second before its release time gives no grant.
- A corpus of 200 public files finishes without a worker crash, and the times are recorded. Targets: PDF of 20 MB and 50 pages in 10 s, DOCX in 20 s, 95th percentile.
- The scorer reads text through the new route, and its storage key can be removed.

## Do not

- No comments on documents (T-084), no viewer page beyond a test page, no video.
- No Ghostscript or cloud converter, and no pictures of every page instead of the text.
- Do not show machine-read text as if the student had written it.
