# T-082 A teacher enters, checks, signs and exports grades at spreadsheet speed

Owner: Syrym. Phase: 3. Depends on: T-044, T-064, T-072, T-073. Size: L. YouTrack: LMS-132.

## Goal

A teacher fills a table of students by criteria from the keyboard or by paste, sees the exact list before signing it, and exports the own groups. A second person finds corrections in one inbox. A student sees weights, own history and what is needed for a chosen result. Requirements: FR-20, FR-287, FR-288, FR-295, FR-299 to FR-305.

## Read

- `documentation/security/grade-ledger.md`
- `documentation/product/assignments.md` (parts "Rubric", "Late policy", "Example of points")
- `documentation/security/access.md` (parts "Roles and capabilities", "Step-up")
- `documentation/web/design.md` (part "Tables")
- `documentation/engineering/performance.md` (web budgets)

## Do

1. Grid at `/courses/{runId}/gradebook?group=&view=` through `GET /api/views/gradebook/{runId}`. Rows are students, columns are assignments, one assignment opens into its criteria. The name column and the header stay visible. Filters live in the URL.
2. Use TanStack Table and TanStack Virtual with ARIA grid roles. Below about 200 rows a plain table is enough. On a phone show a list of students and one form.
3. Cell states are words, not only colour: draft, published, corrected, missing, not checked, excused, not needed, zero, not saved, conflict, proposal. An empty cell never means zero.
4. Editing: arrow keys, Enter, Tab, Escape, digits with a decimal comma or point, undo of the last unsaved edits. Save each cell as a draft with `If-Match`. A 412 shows both values and both names in the cell, and the teacher chooses. Nothing is overwritten silently.
5. Paste a block from a spreadsheet: preview with matched rows and columns, changed values, values above the maximum, unknown students and empty cells. An empty cell changes nothing. Match by column of student codes when it is present, else by the visible order with a warning.
6. Proposals from quizzes, code tests and later deadline changes stand beside the current value. "Take over" fills drafts for a group after a list of exceptions. It publishes nothing.
7. Publishing: call prepare, then show exactly what the server returned: number of grades, lowest and highest value, each old and new value, changes between pass and fail, missing ones. The passkey check covers the hash of this command. A changed version answers 409, the page reads again and asks for a new review. Show the entry as "being verified" until the notary confirms it when that part exists.
8. Correction of a published grade opens a form with old value, new value, reason code and a private note, and sends it to a second person. The screen explains why it is not immediate.
9. Approval inbox `/approvals/grades` for appointed people: who asks, for whom, old and new value, reason, age. Approve with an own passkey check or refuse with a reason. The author sees the request without the button. A prepared rollback of T-044 appears as one item with its whole list.
10. Student page `/grades`: courses, tree of components with weights, points earned, lost and open, late loss apart from the points, letter from the versioned table, admission preview once T-065 is merged, and for each grade every published value with date and reason code.
11. What-if calculator on the same page: the student types values for open items and sees the total and what is needed for a chosen result. It runs in the browser with the operators `weighted`, `points`, `best_of`, `leaf` and `min_percent`. Send no value to the server and store none. When a weight is missing, show a text instead of a number. Label the result as an estimate.
12. Use decimal arithmetic and the rounding place of the scheme. Share test vectors with `gradebook`, so page and server give the same totals.
13. Export of one group: CSV and a print layout with run, group, date, scheme version and check value. The server filters by the teacher's groups, records the export and writes text that starts like a formula as text. Export needs a fresh sign-in check.
14. Hide signals: no count, sign or link to a signal anywhere on these screens.

## Done when

- A Playwright test enters 30 grades by keyboard, pastes a column with one value above the maximum, sees the error in the preview, publishes with one virtual passkey, and the student page shows the new grades. Today `web/` has no gradebook.
- Two teachers edit one cell: the second one sees the conflict with both values, and the server holds the value that was chosen.
- Changing one draft between the list and the passkey check makes publishing fail, and the list is shown again.
- The author of a correction cannot approve it, by the page or by a direct request.
- Three corrections of one grade show four values on the student page.
- The network log of the what-if calculator is empty. Its totals equal those of `gradebook` for all shared vectors to two decimals.
- An export asked for a foreign group is refused. A name such as `=1+1` is text in the CSV.
- A grid with 500 students and 40 columns scrolls without a task longer than 50 ms (target, Playwright trace on a named machine).
- axe passes on grid, preview, inbox and student page. The grid works with a keyboard and a screen reader run is noted with name and date.

## Do not

- No grade write outside the routes of `gradebook`, and no saved passkey answer.
- No automatic publishing of a proposal and no recalculation of a published grade.
- No ranking of students and no comparison with named classmates.
- No predicted grade from a model. The calculator uses only published weights and typed values.
