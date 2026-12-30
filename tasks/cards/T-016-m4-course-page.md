# T-016 Student opens a course and starts its quiz in the web client

Owner: Syrym. Phase: 0. Depends on: T-011, T-012. Size: M. YouTrack: LMS-66 (related: LMS-38).

## Goal

A student sees a list of own courses, opens one, reads its materials and starts the quiz of that course. Screens show course and quiz titles in place of ids where a service has them. One command fills a demo course with synthetic people.

## Read

- `web/src/lib/quizzes/api.ts` (pattern for an API module)
- `web/src/app/dashboard/page.tsx`, `web/src/components/grading/RiskListPanel.tsx`
- `services/courses/README.md` (routes, statuses, example body)
- `services/grading/integration/m4_e2e_test.go` (order of calls that creates course, group and quiz)
- `documentation/web/design.md`

## Do

1. The M4 scenario begins with "opens a course", and #63 to #66 have no such page. Add `web/src/lib/courses/api.ts` and `types.ts` in the style of the quizzes module: one error class with status and code, and problem codes mapped to plain text.
2. Calls through the gateway: `GET /api/courses/v1/courses?limit=&cursor=`, `GET /api/courses/v1/courses/{id}`, `POST /api/courses/v1/courses/{id}/materials/{materialId}/views` with `{"view_duration_ms":45000,"completed":true}`. The list returns summaries after T-012, so modules come only from the single course.
3. Page `/courses`: list with title, all pages through `next_cursor`, states loading, empty, error and stale.
4. Page `/courses/[courseId]`: title, modules in order, materials in order. A `text` material is shown as plain text, never as HTML. A `link` opens only `http` or `https` with `rel="noopener noreferrer"`. The service already hides drafts from students, the page does not filter by status itself.
5. A button "Mark as read" sends the view with the time the material was open. A failed call shows a message and keeps the button.
6. Quizzes of the course: use the loader of T-010 that reads all pages of `GET /api/quizzes/v1/quizzes` and keep the entries with this `course_id`. Show title, opening time in `Asia/Almaty`, time limit, attempts, and a link to `/quizzes/{id}`.
7. The same two pages work for a teacher: own courses, their quizzes, and a link from a quiz to `/risks` with that quiz as filter. An admin gets the course list without links to evidence.
8. Titles in place of ids: course title on the dashboard, on `/quizzes/{id}`, `/risks` and `/risks/{id}`; quiz title on the risk pages. If a title cannot be loaded, show "Course" or "Quiz" with the first 8 characters of the id. No service gives a teacher the names of students or groups today, so those stay short ids. Names come with T-073.
9. Add the links "Courses" for both roles and "Risk review" for teachers to the page header.
10. Seed: `scripts/seed-demo.mjs` (Node, no packages) and the target `make seed-demo`. It reads `E2E_GATEWAY_URL`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` and calls only public routes:
    - two teachers, two groups, ten students with names like "Demo Student 01" and addresses under `examory.test`;
    - one published course with two modules, three published materials and one draft material, first group enrolled;
    - one quiz with 20 questions of one point and four options, published, open for 60 days, one attempt. The frozen reader needs one point per question.
11. The seed can run twice: existing accounts, groups and the course are reused, `--new-quiz` adds a fresh quiz. Random passwords go to a git-ignored file with mode 600 and never to the console. It respects 429 with a pause. It refuses a host other than loopback without `--allow-host <name>`.

## Done when

- A signed-in student goes `/courses`, course, quiz, start, by keyboard only. Today `/courses` gives 404.
- A student of the second group does not see the course, and its address shows "not found".
- The draft material is absent for the student and visible for the teacher.
- Vitest covers: two pages of courses, an empty list, 404, 503, a material text with HTML tags that stay text, a `javascript:` link that is not rendered.
- `make seed-demo` runs twice against `make m4` and the second run creates no account, group or course.
- axe reports nothing on both pages, and both work at 360 px and 1440 px.
- `npm run lint`, `npm test` and `npm run build` pass in `web/`.

## Do not

- No course editor, no file materials, no progress bars. Those are T-075 and T-076.
- No new service route and no change in `services/courses`.
- No real names, groups or course texts of the university in the seed.
- Do not merge before the owner says yes.
