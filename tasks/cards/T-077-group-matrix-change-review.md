# T-077 A teacher changes differences between groups and single students in one table and sees the effect first

Owner: Syrym. Phase: 3. Depends on: T-055, T-060, T-072. Size: L. YouTrack: LMS-127.

## Goal

A teacher sees all assignments of a run by groups in one table, changes several cells, reviews exact dates and affected students, and applies or undoes the change in one action. Changes prepared by `examoryctl`, an MCP client or an import wait on the same review page. Requirements: FR-88 to FR-101.

## Read

- `documentation/product/academic-model.md` (parts "Deadlines are rules", "Change sets")
- `documentation/product/agents-and-bots.md` (part "Approval")
- `documentation/architecture/decisions/ADR-011-change-sets.md`
- `documentation/product/defence-queue.md` (part "Policy per assignment")
- `documentation/security/invariants.md` (INV-05, INV-20)

## Do

1. Table at `/courses/{runId}/differences`: rows are assignments and defence settings, columns are "everyone" and each group. A switch selects what the cells show: due time, opening, cutoff, attempts, defence lessons, places and minutes per lesson, last defence date.
2. A cell shows the effective value and its source. Inherited and changed cells differ by a word or sign and not only by colour. The panel of a cell shows the rule, the date it gives, the author, and "reset to inherited". `reset`, "no limit" and an explicit value are three different choices.
3. A deadline cell accepts a rule (`w7 fri 23:59`, "start of the practice of week 7") or a date. The server parses it and returns the date with weekday. A cell with two possible lessons asks which one.
4. Points, criteria, weights and the need for a defence are the same for all groups. Show them in the column "everyone" only and refuse them in a group column with a text.
5. Editing: arrow keys, Enter, Escape, fill down, selection of several cells, paste from a spreadsheet, import of the CSV table and of the YAML files. Every way collects edits in one draft change set and changes nothing live. An import error names file and line, an unknown key is an error.
6. Row "load": for each lesson with defences show minutes needed, minutes available, students and places, from the plan of T-060. Warn when the time is too short.
7. Personal exceptions in their own tab: student, assignment, kind (later date, more attempts, more time), reason, end. They can only give more. The reason has a hint not to write health details. Exceptions made by an order are read-only here and show the order number.
8. Review page `/changes/{changeSetId}` for all channels, built from server data only: author, client and channel, old and new value by assignment and group, date with weekday and time zone, number of affected students and their list. Dates that move earlier come first, then warnings: holiday, outside the term, before the needed lesson, inside an exam window, three other deadlines on that day, a value without effect.
9. Approval follows the class that the server sets: one click, a fresh passkey check bound to the hash of the difference, or a passkey and a second authorised person. After approval call apply once with an idempotency key.
10. States with own text: draft, needs approval, changed since you opened it, expired, applied, recalculating, refused, reverted. When the same places changed meanwhile, show what changed and require a new review.
11. A change that touches a round of defences that already collects entries is shown as "from the next round". A published grade is never changed; the page shows "gives a proposal for 3 published grades" when `gradebook` reports it. Without an answer of `gradebook` the change is not applied.
12. History with author, channel, approver and "undo". Undo opens a new change set with the review page.
13. A simple edit stays short: change one cell, press "review", press "apply".

## Done when

- A Playwright test changes the due time of one assignment for one of three groups with one edit and one confirmation, and the dates of the other two groups are equal before and after. Today there is no such screen.
- A pasted block of 3 by 4 cells with one wrong value shows 11 changes and one error, and nothing is live before "apply".
- A maximum of points for one group is refused by the server and explained in the cell.
- A change set edited in a second browser while the review page is open cannot be approved from the old page.
- A high-risk change with a click only, with an old session, or with a token of an MCP client is refused. A virtual authenticator test passes with the passkey.
- After undo all effective dates equal those before the change.
- In a list of 40 changes with one date moved earlier, that date is the first row.
- A CSV cell that starts with `=`, `+`, `-` or `@` and is not one of our values is exported as text.
- The table with 40 assignments and 12 groups works by keyboard only, the review page works at 360 px, and axe passes on both.

## Do not

- Do not calculate the risk class, the effective dates or the list of students in the browser.
- No grade, attendance mark or excuse in a change set.
- No approval route for CLI, MCP or bot, and no "approve all" for several change sets.
- No editing of the approved syllabus version here.
