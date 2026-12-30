# T-078 A student knows what to hand in and sees a clear receipt

Owner: Syrym. Phase: 3. Depends on: T-053, T-057, T-058, T-074. Size: L. YouTrack: LMS-128.

## Goal

Before starting, a student reads on one page what is asked, by when, for how many points and if there is a defence. Uploading survives a bad network, and the page says "handed in" only after the server gave a receipt. Requirements: FR-7 to FR-10, FR-105, FR-116 to FR-124, FR-420, FR-228 to FR-233.

## Read

- `documentation/product/assignments.md`
- `documentation/architecture/files.md` (parts "From the device to the reader", "States")
- `documentation/architecture/services/assignments.md` and `documentation/architecture/services/files.md`
- `documentation/web/references.md` (rows Assignment)

## Do

1. Page `/assignments/{id}` through `GET /api/views/assignment/{id}`. First screen: title, own deadline with time zone and "why this date", total points split into work and defence, attempts left, state. Below: task text and files, criteria with points and levels, late rule with one worked example, accepted types and size, allowed use of AI tools, and defence mode with the allowed lessons.
2. Three steps with a state each: hand in, defend, grade. The step "defend" shows dates now; the choice of a day comes with T-080.
3. When the task changed after publication, show old and new wording and the time.
4. Upload by file dialog, drag and drop, paste, and `capture` for the camera of a phone. Check name, type, size and number against the file policy before the start and name the broken rule. The server check stays the real one.
5. Use only the protocol of T-057: create the upload with purpose `submission`, single PUT up to 16 MiB, parts of 8 MiB above it, four at a time, then complete. Hash the parts in a Web Worker, so the page stays usable.
6. Resume: keep upload id, name, size, modified time and part hashes in IndexedDB, without the content. After a reload ask for the same file, compare the hashes, ask the server which parts arrived and send only the rest. Another file starts a new upload. Expired part addresses are requested again. Delete the record after the receipt or at sign-out.
7. Show the states of a file as different texts: sending 45 %, waiting for the network, received at 23:41:07, checking, ready, refused with a reason, "check failed, we try again". A failed check is not the student's fault and never looks like "ready".
8. Handing in is a separate action from the upload: `POST .../assignments/{id}/submissions` with one `Idempotency-Key` per action. If the student presses "hand in" while a file is still sending, say "will be handed in when the upload is complete" and send it then. The server time of that action decides lateness.
9. Receipt: assignment, attempt number, file names, sizes, SHA-256, server time, on time or late by how much. It can be printed and downloaded, and it stays on the page. A lost answer after pressing the button is asked again with the same key and never shown as handed in before the server says so.
10. A file that is uploaded and not handed in shows "draft, not handed in" on this page and at home.
11. Team: members with confirmed and invited state, the joint submission with who handed in and when. A confirmed member can open it. An unconfirmed person cannot. Each member sees own defence and own deadline.
12. A file refused after the deadline keeps its receipt. Show who was told and until when a replacement is allowed.
13. Outage at the deadline: "Files cannot be received now. Your deadline is decided by the teacher, not by this error." Show the time of the last try, keep the chosen file, and do not promise an extension.
14. Before the hand-in show first page and page count when `files` provides them (T-058, T-067), and warn about a damaged PDF.
15. Kind `text`: a plain text editor on the page with a word count.
   - The draft is saved to module `academics` 2 seconds after the last change (design value) with `If-Match`. It survives a reload and shows "saved", "not saved" or "changed in another window". If the draft route does not exist, add it to `academics` with a review by Aitbek.
   - Handing in uses the same action, receipt and SHA-256 as files. `academics` freezes the text and stores it as a UTF-8 file in `files` by a job, so the teacher page and the text check of T-118 read it like an upload. The event `submission.created` goes out after this job. When `files` is down, the student still gets the receipt.
16. Kind `project`: show each part with its own deadline, points, state and receipt.

## Done when

- A Playwright test uploads 40 MiB, cuts the network at 50 %, reloads, chooses the file again and finishes. The log shows that at most one part per stream was sent twice. Today `web/` has no assignment page.
- The word "handed in" appears in the page only after the 201 answer. A test drops this answer once and finds one submission and one receipt.
- Two hand-ins at once with one attempt left give one receipt and one clear refusal.
- With the scanner stopped, the file stays "checking" and the receipt is already visible.
- Changing the computer clock by two hours changes neither the shown deadline state nor "late".
- A student of another group and an unconfirmed team member get 404 for the page and for the file.
- At 360 px the deadline, the points for the defence and the attempts left are visible without opening a panel. axe and keyboard-only checks pass, also for the drop area.
- After sign-out IndexedDB holds no file name.
- A text typed on the page survives a reload and is handed in without a file, also with `files` stopped. The receipt shows its hash.
- A project with two parts shows two deadlines and gives two receipts.

## Do not

- No certificates here. They go to service `absence` through T-079 only.
- No comments on a PDF (T-084), no code editor (T-093), no diagram editor (T-085). No formatting in the text editor beyond paragraphs.
- No file bytes through the Next.js server and no signed address in a log or in an error report.
- Do not show a similarity or risk result to the student.
