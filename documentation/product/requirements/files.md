# Requirements: files and documents

Read this when you build or test uploads, file checks, the document viewer, comments on a document, or the delivery and deletion of files.

Status: planned unless the first table says otherwise. Design: [files.md](../../architecture/files.md). Reason: [ADR-014](../../architecture/decisions/ADR-014-files.md). Numbering, priorities and common rules: [specification.md](../specification.md). Numbers are proposed defaults or targets unless a source is named.

## What exists today

| Part | State |
|---|---|
| Direct upload by a student with a signed form; text, Markdown, Python and Java files up to 2 MiB | in open pull request #58 |
| Garage as storage for development instead of the archived MinIO | in open pull request #71 |
| PDF, Office files, images, resumed uploads, malware check, viewer, comments, OCR | planned |

The specification v1.1 allows PDF, TXT and ZIP up to 20 MB (section 6.3).

## Accepted types

| Group | Types | Shown in the browser | Priority |
|---|---|---|---|
| Document | PDF | yes | must |
| Office | DOCX, PPTX, XLSX | as a PDF copy | must |
| Picture | PNG, JPEG, WebP | yes | must |
| Text and code | TXT, MD, CSV, source files | as text | must |
| Archive | ZIP | list of contents | must |
| OpenDocument | ODT, ODP, ODS | as a PDF copy | should |
| Other | types that a teacher adds for a course, for example network or CAD files | no, download only | should |
| Audio, video | common formats | player | could |

## Upload and check

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-226 | must | teacher | `files` shall let the teacher choose allowed types, the largest size and the number of files for an assignment inside the limits of the university. | A file outside the rule is refused before the upload starts, and the message names the rule. |
| FR-227 | must | system | `files` shall find the real type from the content and refuse a file that does not match its name. | A program renamed to `.pdf` is refused. |
| FR-228 | must | student | `files` shall continue an interrupted upload without sending the received parts again. | After a 30 second break at most one part per stream is sent again (target). |
| FR-229 | must | student | `files` shall confirm a finished upload with name, size, SHA-256 and server time. | The value equals the hash of the stored bytes; the upload address cannot change them afterwards. |
| FR-230 | must | student | `web` shall show one of the states received, checking, ready, refused with a reason, or failed. | With a stopped scanner the file stays in "checking" and is never shown as safe. |
| FR-231 | must | system | `files` shall check every file in a one-use sandbox without network before another person can open it. | Test files with malware, archive bombs, nested archives and path tricks are all refused in bounded time. |
| FR-232 | must | teacher | `files` shall keep the first receipt when a file is refused after the deadline and let the teacher allow a replacement. | Student and teacher are told at once; the replacement has its own time limit. |
| FR-233 | should | student | `web` shall show the first page, the page count and whether the file opens before the student hands it in. | A damaged PDF gives a warning before the hand-in. |
| FR-234 | should | system | `files` shall limit the storage per user and course and remove unfinished uploads after 24 hours. | Parallel uploads cannot pass the limit. |
| FR-235 | could | student | `web` shall join several photos into one PDF. | Five pictures become five straight pages in the chosen order. |

## Reading and comments

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-236 | must | system | `files` shall keep the original unchanged and work on copies. | The hash of the original is the same after viewing, commenting and export. |
| FR-237 | must | student, teacher | `web` shall show PDF, Office files, pictures and text in the browser without a download. | The first page is visible within 1 second on a desktop and 2 seconds on a phone, 75th percentile (target). |
| FR-238 | should | teacher | `web` shall let the teacher open the original when the copy is incomplete. | The viewer says "cleaned copy"; the original opens after a warning, and this is recorded. |
| FR-239 | must | teacher | `web` shall let the teacher attach a comment to an exact place of one file version and optionally to a criterion. | The comment stays at the same place at every zoom level and does not appear on another version. |
| FR-240 | must | student | `files` shall show comments to the student only after the teacher releases them. | A draft comment is invisible for the student, and the comment has no field for points. |
| FR-241 | should | system | `files` shall extract text from documents and recognise text in scans in Kazakh, Russian and English. | Character and word errors are reported separately for each language on a fixed test set. |
| FR-242 | should | student | `web` shall search inside the released materials of the student's courses. | A word inside a PDF finds the page; an unreleased file is never found. |
| FR-243 | should | student, teacher | `files` shall create a PDF copy with comments and criteria. | The copy opens in a common PDF reader with all released comments. |
| FR-244 | could | teacher | `web` shall let the teacher reuse their own comments by criterion. | A stored comment is inserted by keyboard. |
| FR-245 | could | teacher | `web` shall show two versions of a document side by side with text differences. | A changed paragraph is marked. |
| FR-246 | could | teacher | `web` shall play a lecture video with subtitles inside the course. | The video plays without leaving Examory; storage and delivery still need a design. |

## Access and storage

| ID | Priority | Actor | Requirement | Acceptance check |
|---|---|---|---|---|
| FR-247 | must | system | `files` shall check the right of the user each time a file is opened and give access for at most 5 minutes at a time. | A student removed from the group cannot open the file with an address received before; long reading continues through a new check. |
| FR-248 | must | system | `files` shall deliver user files from a separate domain without a session. | An uploaded HTML or SVG file runs no script and sees no cookie of Examory. |
| FR-249 | should | student | `files` shall give every confirmed member of a team access to the files of the team. | A person who leaves the team loses access at the next opening. |
| FR-250 | must | system | `files` shall store student work and personal files only in Kazakhstan. | A write of such a file to storage abroad fails in a test. |
| FR-251 | should | teacher | `files` shall copy course material to public storage only after the teacher confirms that it has no personal data. | A spreadsheet with names from the course list gives a warning first. |
| FR-252 | must | system | `files` shall delete an expired file together with its copies and repeat the deletion after a restore. | After a restore of an older backup the file is deleted again before users get access. |

## Changes to the present specification

| Present | Change |
|---|---|
| FR-8 | Adds direct and resumed upload, checks in a sandbox, visible states (FR-228 to FR-231) |
| NFR-6 | Links live at most 5 minutes for files; evidence keeps the present limit of 10 minutes |
| Section 6.3, uploads | More types, and a size set per assignment instead of 20 MB for all |
| Section 1, MinIO | Garage for development, managed storage in Kazakhstan for production |

Certificates never pass through `files`, see [attendance.md](attendance.md). Exam evidence has its own storage. Acceptance scenario: AC-18 in [specification.md](../specification.md).
