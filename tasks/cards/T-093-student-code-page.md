# T-093 A student writes, runs and submits code on one page, also without a stable network

Owner: Syrym. Phase: 3. Depends on: T-072, T-091. Size: L. YouTrack: LMS-143.

## Goal

A student reads the task, writes code, runs it on the samples and submits it without leaving the page, on a laptop or a phone. A lost connection, a reload or a second tab costs no confirmed text. Requirements: FR-195, FR-196, FR-200, FR-203.

## Read

- `documentation/product/live-coding.md`
- `documentation/web/architecture.md` (data layer, accessibility, exam client)
- `documentation/web/design.md`
- `documentation/web/references.md` (references for the code workspace)
- `documentation/engineering/performance.md` (code editor page, code runs)

## Do

1. Read the OpenAPI file of `coderun`: `GET /api/code/v1/tasks/{assignment_id}`, drafts, updates, runs, events, `GET /submissions/{id}/judgement`. Submit goes to the assignments route of `core` with `{draft_id, version}` and an idempotency key.
2. Page in `web/apps/app`: statement, limits, criteria with points and own deadline on one side; editor on the other; below it tabs "Samples", "Own input", "Output", "Result". Under about 900 px the parts become tabs, and the draft state and the submit button stay visible. Keep the workspace in a shared package, so that `web/apps/exam` can use it for exam tasks. That use needs T-086 on main and `coderun` accepting the attempt token; if one is missing, write a follow-up card.
3. Editor: CodeMirror 6, loaded only on code tasks and with one language at a time (Python, Java, Go, C++, JavaScript, SQL). Help level from the task: none, syntax, completion. Print the way out of the editor on the page ("Esc, then Tab"), and test it. Give the editor a label, a line and column readout and a setting for font size.
4. Draft saving:
   - collect changes every 2 to 3 s into numbered batches (`client_id`, `client_seq`, `base_version`), with positions in UTF-16 units as `coderun` expects. `@codemirror/collab` fits; check its present API;
   - write each batch to IndexedDB first, encrypted like the log of T-086, and delete it after the confirmation. Send in order, repeat with a growing random delay;
   - status line: "saved on the server 14:02", "saving", "saved on this device, offline since 14:03", "not saved" with the reason;
   - a second tab or device is read-only and shows "open in another window" with a button to take over;
   - when the server has a newer version than the device, show both texts and let the student choose. Never merge silently.
5. Run: button and shortcut. Show the place in the queue, then output, error text and time by server-sent events, with polling as the fallback. Keep the last output on the screen when the stream breaks. Output is plain text, cut at a limit with a note.
6. Submit: a dialog shows language, last saved version, attempts left and the deadline. If the last batch is not confirmed, wait or say so. The receipt shows server time, attempt number and the hash of the code. "Received, waiting for tests" is a normal state.
7. Result: verdict and points for each test group as far as the feedback level allows, in words and with an icon. Say that the points are a suggestion until the teacher releases them. `needs_review` reads "our system could not test this; your work is received". Hidden tests show no input, output or exact time.
8. Deadline by the server clock. In exam mode explain in advance that the last confirmed draft is submitted at the end if nothing was submitted by hand. In homework show "not submitted" clearly and submit nothing. Text that arrives later is shown as "kept for the teacher, not part of the submission".
9. Preview in the browser for Python (Pyodide), SQL (PGlite) and JavaScript (a worker), loaded on the first use from our own files:
   - the runner page has its own host name and sits in a frame with `sandbox="allow-scripts"` and without `allow-same-origin`; its policy forbids connections after loading;
   - stop an endless loop by ending the worker;
   - label the output "preview in your browser, not tested by Examory". Send no result to the server.
10. When live reading by the teacher is possible for this task, show the notice of T-094 the whole time. Until then the notice component has no source and stays hidden.

## Done when

- Playwright: 10 minutes offline with typing, a reload in the middle, then reconnect. Server text and screen text are identical, with Kazakh letters and emoji in the code. It fails today, because the page does not exist.
- Killing the tab loses at most 3 s of typing, and no confirmed text.
- A test submits while a batch is on its way; the receipt names the version that contains the last visible text.
- Text sent after the deadline never appears in the submission. Homework without a submit action has no submission.
- Two windows: the second cannot type until it takes over, then the first cannot.
- The whole path from statement to result works by keyboard only, and axe finds no violation at 360 px and at 200 % zoom. A person tries the editor once with a screen reader and writes down the result.
- In Chromium, Firefox and WebKit code in the preview frame cannot read cookies, storage or the page, cannot call the API and cannot navigate the top window. An endless loop ends within 1 s after the limit.
- Editor page with one language is at most 350 KB of compressed JavaScript; pages without a code task load none of it.
- One sample program for each verdict shows the right text in three languages.

## Do not

- No teacher screens (T-094) and no language servers in the cloud.
- No recording of typing, no paste counter, no text about suspected cheating.
- Do not judge or show points from a run in the browser.
- Do not use Monaco; its own documentation says that mobile browsers are not supported.
