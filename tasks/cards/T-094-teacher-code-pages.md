# T-094 A teacher builds a code task in a form and sees where a group is stuck

Owner: Syrym. Phase: 3. Depends on: T-093. Size: L. YouTrack: LMS-144.

## Goal

A teacher makes, checks and publishes a code task without a console, sees during the lesson who works and which tests fail, and confirms the suggested points for a whole group in one step. Requirements: FR-215, FR-216.

## Read

- `documentation/product/live-coding.md`
- `documentation/product/agents-and-bots.md` (section "Approval")
- `documentation/security/access.md`
- `documentation/security/grade-ledger.md`
- `documentation/security/privacy.md`
- `documentation/web/design.md`

## Do

1. Task form in `web/apps/app` with sections: statement (one language needed, others optional), languages, starter code, function signature or whole program, samples, hidden test groups with points, limits, solutions (right and wrong, with the expected result), mode, attempts, feedback level, map from test groups to rubric criteria.
2. The form reads and writes the package format of T-068 through `coderun`: `POST /api/code/v1/problems`, `PUT /problems/{id}/package`, `/validate`, `/publish`. "Import folder" and "Export folder" use the same archive as the command line. The server builds the archive in one fixed order, so the same content has the same hash.
3. Hidden tests can be uploaded as files or typed. Show sizes, and never load a large file fully into the page. The page says that hidden tests do not belong into a public repository.
4. Validation report: a table of solutions by tests with verdict and time, each problem with its field or file and line. The proposed time limit comes from the production class of host. "Publish" stays closed, with the reason beside it, until the reference solution passes all tests and at least one wrong solution fails.
5. After release or the first submission every change of tests, points, limits, attempts or deadline becomes a change set (T-055): difference, affected students, passkey. Differences between groups (deadline, languages, attempts) are the group overlay of T-077, with a link to it.
6. Lesson view for a group: students by test groups, plus last save, language, attempts, connection and "submitted". Data arrives by the event stream with small updates; show the time of the last update. Sort by "no save for a long time" or "fails group 2". A second table shows which test groups fail for most students and contains no names.
7. Live code, read-only:
   - it is off by default and a setting of the task with its own policy; switching it on after students started needs a change set and a notice;
   - each student sees a permanent notice as long as live reading is possible, before typing starts, in the language of the page: who can read the code, when, and that it is not recorded;
   - the teacher opens one student at a time (`GET /drafts/{id}/live`). `coderun` writes an audit row with teacher, student, task and time for each opening;
   - no typing speed, no playback, no paste count, no "suspicious" mark. A student who did not agree to an optional recording is not marked.
8. Results: a list of proposals from `gradebook` with exceptions first (`needs_review`, late, no submission, result near the time limit, changed after a rejudge). The teacher changes single values, then confirms the group through the publishing step of T-064 and T-043 with one passkey check. A defence part stays open.
9. Rejudge: choose one, some or all, give a reason, see "18 results would change, 3 over the pass mark" before the start. Old results stay in the history. A published grade does not change; a difference comes back as a proposal and follows the correction path of T-044.
10. Exam help: "judge later" accepts code without tests when the runners are down, with a banner for the students. More time for a room uses the action of T-049 when the task belongs to an exam.
11. States: runners down, group empty, task without submissions, teacher without this group (404).

## Done when

- Playwright: a teacher creates a task in the form, validation fails for a wrong expected output and names the test, the teacher repairs it and publishes. It fails today, because no form exists.
- For three sample tasks the form and `examoryctl` (or the library of T-068, if T-099 is not on main) give the same package hash. Import followed by export changes no byte.
- The publish call is refused by the service when the reference solution fails, also when the button is bypassed.
- With 150 invented students the lesson view updates in at most 100 ms of browser work per change (target, from a trace).
- A teacher of another group gets 404 for the table, the live code and the results.
- Each opened draft creates exactly one audit row, and the notice is visible to the student in every task with live reading. With the setting off the route refuses.
- Confirming a group creates the grades once, with one passkey check, and leaves the excluded students as proposals.
- A rejudge after publication changes no published grade in the test, and the preview number equals the number of changed results.
- MCP, CLI and bot tokens are refused on live code, rejudge and hidden test download.
- Form and tables work by keyboard only, and axe reports no violation.

## Do not

- No risk signals and no similarity results on these pages. They belong to T-121.
- No remote typing into the code of a student.
- No automatic publication of points, also not for tasks where all tests pass.
- No hidden tests in browser storage, addresses or logs.
