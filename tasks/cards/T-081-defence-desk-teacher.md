# T-081 A teacher runs the queue and grades by rubric on one screen

Owner: Syrym. Phase: 3. Depends on: T-064, T-072, T-073. Size: L. YouTrack: LMS-131.

## Goal

During a lesson the teacher calls students, opens the defended work and enters points by criterion without leaving one screen. The outcome of the defence and the points are saved as two visible steps, and the whole group is published once at the end. Requirements: FR-179, FR-182 to FR-186.

## Read

- `documentation/product/defence-queue.md` (parts "Live defence", "Result and grade")
- `documentation/product/assignments.md` (part "Rubric")
- `documentation/security/grade-ledger.md`
- `documentation/security/invariants.md` (INV-01, INV-02, INV-07)
- `documentation/web/references.md` (row "Rubric, grading")

## Do

1. Screen `/defence/sessions/{id}/desk`, for the examiner of the session or the appointed substitute. Three parts: queue, submission, rubric. On a tablet the queue becomes a drawer. The parts can be resized by mouse and by keyboard.
2. Queue: number, name, assignment, state, waiting time, team members. Actions: start session, call next, absent, move to the end (once per session), start, finish. Show an action only in a state where the server allows it, and show the refusal text when another device was faster.
3. Submission: the version that `defence` fixed at the start, with attempt number, hand-in time and late state. Show text and code in the page; open other files through a grant of `files`. A later upload is shown as "not part of this defence".
4. Rubric: criteria of the stages `work` and `defence` with maximum and levels. Late loss is shown apart from the points. Totals come from the server.
5. Keys: digits set the points or the level of the focused criterion, arrow keys move, a decimal can be typed. Digits work only while the rubric has focus and never in a text field, and the teacher can switch single-key shortcuts off (WCAG 2.1.4). A help panel lists the keys.
6. Points are saved as drafts in `gradebook` with `If-Match`, 1 second after the last change (design value) and at once on finish. Drafts need the normal session only. A draft is not visible to the student.
7. "Finish" does two separate things and shows both states:
   - step 1: outcome (`defended`, `redo`, `not_defended`) to module `defence`, with one idempotency key and without any field for points;
   - step 2: draft points to `gradebook`, sent by the browser session to the grade route.
   If step 2 fails, the row reads "defended, points not saved" with "try again", which uses the same key. If step 1 fails, the points stay as a draft and the queue does not move.
8. For a team each member has an own outcome and own defence points. The points for the work are shared.
9. Correction of an outcome is a new record with a reason. The old one stays in the history.
10. End of session: summary with defended, redo, absent, and defended without points. "Publish group" calls prepare in `gradebook`, shows the list made by the server, asks for one passkey check and publishes (T-043). Missing points are an exception in the list and never become zero. The teacher can also leave and publish later.
11. If `gradebook` is down, the lesson goes on: outcomes are saved, points wait on the screen as "not saved" and are sent again. Warn before closing the tab.
12. Printable list for a room without a network, and entry of outcomes afterwards with the mark "entered later".
13. The view returns `signals: hidden` for a work whose points are not saved. The queue list and the desk contain no signal, count or colour that hints at one.
14. Link "open classroom board" to the board of T-080 when it exists.

## Done when

- A Playwright test runs a session with three students by keyboard only: call, start, enter points, finish, publish with a virtual authenticator. The student sees the grade only after publishing. Today no such screen exists.
- With `gradebook` stopped, the outcome is saved and the row says "defended, points not saved". After the restart one press saves the points once.
- The recorded requests to `defence` contain no field for points, and its schema refuses one.
- A search in the answers of the desk view and of the queue finds no signal id, category or level, also when the student has an open signal.
- Two browsers of the same teacher call the next student at the same moment: one call is accepted, and the other screen updates.
- Typing `5` in a comment field changes no points. With shortcuts off, digits do nothing in the rubric list.
- An assistant without the examiner role, a teacher of another group and an administrator get 404 or 403 as the access table says, and no publish control.
- Publishing 25 defences needs one passkey check.
- axe, 200 % zoom and tablet width (768 px) checks pass.

## Do not

- No grade write from `defence`, from its events or from the stream.
- No automatic zero for an absent student and no attendance mark from the queue.
- No comments on the exact place of a PDF: T-084. No suggestions of a model: T-126.
- Do not ask for a passkey during the lesson, only for publishing.
