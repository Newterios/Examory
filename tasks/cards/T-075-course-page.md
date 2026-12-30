# T-075 One course page holds weeks, materials, lectures, quizzes and grades

Owner: Syrym. Phase: 3. Depends on: T-053, T-056, T-074. Size: L. YouTrack: LMS-125.

## Goal

A student follows a course from one page: weeks, materials, video lectures with their quizzes, assignments, news, grading weights and own attendance. A teacher creates and publishes modules on the same page. Requirements: FR-4, FR-5, FR-6, FR-83, FR-84, FR-104, FR-246, FR-380.

## Read

- `documentation/product/academic-model.md` (parts "The objects", "Syllabus as data", "Change sets")
- `documentation/product/university-today.md` (row about lecture quizzes)
- `documentation/architecture/services/courses.md`
- `documentation/architecture/services/quizzes.md`
- `documentation/web/references.md` (rows Course page)

## Do

1. Replace the plain course page of T-016 by `/courses/{runId}`, fed by `GET /api/views/course/{runId}` with the pattern of T-073.
2. Week list from the calendar of the run: number, dates, topic, typed items (lecture, practice, material, video, assignment, quiz, exam, news). The current week is open and marked by a word. A "today" link jumps to it. A week without lessons shows the reason, for example the holiday.
3. Each item shows its own state: done, due with date and time zone, late, opens on a date. A student sees dates of the own group only.
4. Materials: kinds text, link, file and video, each with a release time. Before that time the service returns no title, text or link to a student in the view, in a direct request and in search. The teacher sees the item with "opens on ...".
5. Video lecture: player or link, duration, text description, subtitles when the source has them, and the quiz of the lecture below it with its state (not started, running, handed in, score released or "waits for release"). Load an outside player only after a click, because it sends data to another company. Name that company beside the button.
6. A view counts once. Today `POST /api/courses/v1/courses/{id}/materials/{material}/views` publishes `material.viewed`. Send it when the material was open for a few seconds, repeat it with the same key after a network error, and check on the server that a second view does not raise the completion. A reload, two tabs and React running an effect twice must not add a view.
7. Grading scheme: tree of components with weights and operators, points earned, points lost and points still open. The three numbers sum to the maximum. Missing, not checked, excused, not needed and zero are five different texts.
8. Attendance block from T-056: counted lessons, present, late, excused, percentage, threshold, and how many more lessons may be missed. Without a counted lesson it says "no data". It is information and never says "not admitted".
9. News: list with publication time and author role. The API comes from T-051. News of the school stands on the home page of T-074. A teacher writes news for the run or for one group, with a start and an optional end. Render Markdown without raw HTML and mark outside links.
10. Teacher mode on the same page:
    - create, order, edit, publish and archive modules and materials by buttons and by keyboard, drag is an extra;
    - set the release time and preview the page as a student of a chosen group;
    - assign an existing quiz to a group with a window (`PUT /api/quizzes/v1/quizzes/{quizId}/assignments/{groupId}` or its successor in `exam`);
    - changes go through a change set (T-055, not a listed dependency: if it is not merged, finish the student part first). Text, material and news need one click. A quiz window that already applies needs what the server asks for.
11. Two teachers edit one module: send the version, and show both texts on a conflict.
12. When the server answers `content_closed` during a quiz, show "This course is closed until the end of the quiz" and the time. Do not keep closed content in the page.

## Done when

- A Playwright test as student opens a course with 10 weeks at 360 px, jumps to today, opens a material twice, reloads and finds completion counted once. The page of T-016 is a plain list without weeks, so the test fails before this task.
- One second before the release time a direct request, the view and the search return nothing about the material. One second after it they do.
- Two students of different groups see their own dates and never the dates of the other group.
- A teacher creates a module with a video and a quiz, publishes it, and the student sees it without a reload. A teacher of another run gets 404.
- Weights on the page equal the scheme in the API. The earned, lost and open points of a hand-made example sum to its maximum.
- A script tag and a `javascript:` link in news or in a material do not run. The content policy test reports no violation.
- With the quiz service stopped, weeks and materials still show, and the quiz part says that it is not available.
- axe, keyboard-only and 200 % zoom checks pass in `kk`, `ru` and `en`.

## Do not

- No editor for questions: T-088. No upload screen: T-078. No marking of attendance: T-083. No syllabus editing: T-076.
- Do not calculate dates, totals or percentages in the browser.
- No risk signal and no completion of other students on this page.
