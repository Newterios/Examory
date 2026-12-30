# T-084 A teacher comments on the exact place of a PDF and ties it to a criterion

Owner: Syrym. Phase: 3. Depends on: T-064, T-072, T-067. Size: L. YouTrack: LMS-134.

## Goal

A teacher reads a submitted PDF in the browser, puts comments on exact places, connects them to rubric criteria and releases them together. The student then sees them at the same places and can export a copy with comments. Requirements: FR-239, FR-240, FR-243, FR-244.

## Read

- `documentation/architecture/files.md` (derivatives, reading a file, comments)
- `documentation/product/assignments.md` (rubric versions, stages)
- `documentation/security/threat-model.md`
- `documentation/web/design.md`
- `documentation/engineering/performance.md` (section "Files, signals and code runs")

## Do

1. Service `files`: add a migration with table `annotation`: `id`, `file_id`, `derivative_sha256` (hash of the clean copy), `page`, `kind` (highlight, text, ink, point), geometry in PDF units (quads or ink path), `body`, `criterion_id` (nullable), `author_id`, `state` (`draft`, `released`), `revision`, times. There is no field for points, and the request schema refuses one.
2. Endpoints with OpenAPI entries: `GET`, `POST`, `PATCH`, `DELETE /api/files/v1/files/{id}/annotations` with `If-Match` on changes, a release action for all drafts of one author on one file, and `POST /api/files/v1/files/{id}/exports` for the annotated copy.
3. Rights, checked in the service on every call:
   - create, edit, delete a draft: only its author, and only a teacher of the course run or an assistant assigned to the group;
   - read drafts: teachers and assistants of that group; release: a teacher;
   - the student and team members read released comments only and write none;
   - everybody else, and every MCP, CLI and bot token: 404.
4. Viewer: build it in `web/apps/app` with `pdfjs-dist`, loaded only on this route. Version 6.5.438 was the newest on 28 December 2026; versions from 5.6.83 up to but not including 6.2.108 have the script flaw GHSA-hq66-cqwq-w95j. Set `enableScripting: false`. Read the current API documentation before coding.
5. Put the viewer into a frame with `sandbox="allow-scripts"` and without `allow-same-origin`. Proposed form: the page around it fetches byte ranges with the file session of T-067 and passes them into the frame through the range transport of pdf.js, so the frame itself runs with `connect-src 'none'`. Test that the worker of pdf.js starts in such a frame. Accept messages only from the known window and with a checked shape.
6. Load by range, page one first. The file session ends after a while, so renew it during long reading. A refused renewal closes the document with a clear text.
7. Draw comments in our own layer over the page. Store positions in PDF units and convert them for zoom, rotation and pixel ratio. Text comments are plain text, rendered as text.
8. Grading layout: document and rubric side by side with a resizable border, on a phone as tabs. A comment can be filtered by criterion. A teacher can insert an own earlier comment for the same criterion with the keyboard.
9. Show "cleaned copy" above the document, with the link to the original in isolation from T-067. A comment belongs to one version: when the derivative is rebuilt with another hash or a new attempt is handed in, old comments stay with the old version and the screen says so.
10. Export: a worker in the sandbox writes released comments and criteria into a new PDF. The original and the clean copy stay untouched.
11. Add comments to the retention table of the data file from T-047 and to the deletion job of `files`.

## Done when

- A Playwright test creates one comment of each kind, changes zoom to 50 %, 200 % and rotates the page. The anchor stays within 2 CSS pixels of its place in the text (proposed tolerance). It fails today, because there is no viewer.
- A table test calls all annotation routes as author, other teacher, assistant, student, team member, stranger, MCP and bot token and gets the expected answer in every cell. A student never receives a draft, also not in a count.
- A request with a field `points` is refused, and a network log of the comment flow shows no request to `gradebook`.
- The SHA-256 of the original is the same after viewing, commenting and export.
- The set of hostile files (document scripts, launch and URI actions, attached files, very large page boxes, thousands of annotations) runs no script, opens no address and leaves the page usable.
- First page of an invented 50 MB file: the time is measured and written next to the target of 1 s on a desktop and 2 s on a phone (p75).
- Two teachers who edit one comment see the conflict (412), and nothing is lost.
- The rubric and the comment list work with keyboard and screen reader, and axe reports no violation at 200 % zoom.

## Do not

- Do not save points from this screen. Points go to `gradebook` through the form of T-064.
- Do not show risk signals here.
- Do not change the original or draw comments into it.
- Do not render HTML or SVG files of students in this viewer.
