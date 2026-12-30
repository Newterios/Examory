# T-076 A teacher fills the syllabus once, the PDF is printed from the same data

Owner: Syrym. Phase: 3. Depends on: T-055, T-072. Size: L. YouTrack: LMS-126.

## Goal

A teacher writes the syllabus in sections and sees at once what is missing. The programme head compares versions and approves. The approved version gives the PDF, so the document and the system cannot disagree. Requirements: FR-75 to FR-82.

## Read

- `documentation/product/academic-model.md` (parts "Syllabus as data", "Grading scheme", "Change sets")
- `documentation/product/assignments.md` (part "Rubric")
- `documentation/security/access.md` (rows about syllabus and weights)
- `documentation/web/design.md`
- `.claude/rules/web.md`

## Do

1. Editor at `/courses/{courseId}/syllabus/{version}` with one address per section: outcomes, weeks (topic, hours, lesson kinds), literature, grading scheme, assignments with rubrics, attendance rule, policies, consultation times. A side list shows each section as complete, incomplete or with an error.
2. Read and write through the course version API of T-051 and the scheme and rubric API of T-053. The version is structured data. No section is one large text field.
3. Autosave 2 seconds after the last change (design value) with `If-Match`. Show "saved at 14:20", "not saved, retrying" and "changed by somebody else". On a conflict show both texts and let the teacher choose for each field. Never overwrite silently.
4. Checks run on the server and return a list with a path to the field. The page shows them beside the field and in one list:
   - weights of one level sum to 100, with the current sum on the screen;
   - no component key twice, for example two midterms;
   - criteria of each part of a rubric sum to its points;
   - defence points only with an optional or required defence, and an optional defence has a rule for students who do not defend;
   - every graded assignment has a component and a rubric or a quiz;
   - every required defence has a lesson after the due date;
   - each deadline is a rule or a date inside the calendar. A placeholder such as the year 2099 is refused;
   - title and syllabus texts exist in all three languages. Show the missing ones as a list with a jump to each field.
5. Weeks can be pasted as a table from a spreadsheet (number, topic, hours) with a preview before saving.
6. Send for approval only without errors. After sending, the version is read-only until the decision.
7. Review page for the programme head: differences from the last approved version, grouped as weights, assignments and points, weeks, texts. Changed weights and dates come first. Actions: approve, or return with a comment to a section. The author cannot approve. A named deputy with an end date can. The server decides if a passkey check is needed.
8. An edit of an approved version creates the next draft. The approved one never changes.
9. PDF: a River job renders the approved version with Typst in a container without a network, with pinned Typst and font files. Templates live in the repository. Output in `kk`, `ru` and `en`, checked against PDF/UA-1. Store file, SHA-256, version id and template version. A new version gives a new file, the old file stays.
10. Treat every text as data in the template. A title with Typst markup must print as typed and must not read a file.
11. "Create a run from this version" opens the run with its defaults. Publishing the run shows the list of refusals of the server, each with a link to the place.

## Done when

- A teacher enters 30 + 30 + 30, sees "90 of 100", and "send for approval" stays refused by the server also in a direct request. 30 + 30 + 40 passes. Today there is no editor and no such check on a screen.
- The author of a version who is also programme head cannot approve it.
- Two browsers edit the same week: the second one sees the conflict and both texts, and no text is lost.
- After a network break of 30 s while typing, all text is saved. After a reload the draft is complete.
- A test reads the text of the three PDFs and finds the same weights and week numbers as in the API. The PDF/UA-1 check of the renderer passes.
- A title `#read("/etc/hostname")` appears in the PDF as plain text.
- A run with a deadline in 2099 is refused, and the message links to the assignment.
- The difference page lists one changed weight and one moved topic of the test data, and nothing else.
- axe, keyboard-only and 360 px checks pass. Every section can be filled without a mouse.

## Do not

- No free formulas for grades. Only the operators `weighted`, `points`, `best_of` and `leaf`.
- No upload of a PDF as the syllabus and no reading of an old PDF by a model.
- No group differences here: T-077. No change of a running course outside a change set.
- Do not invent official values such as the attendance threshold. A missing one is shown as "set by the university".
