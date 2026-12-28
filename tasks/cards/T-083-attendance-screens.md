# T-083 A teacher marks attendance in the lesson, a student sees how the percentage is made

Owner: Syrym. Phase: 3. Depends on: T-056, T-072, T-073. Size: L. YouTrack: LMS-133.

## Goal

A teacher opens the list of today's lesson on a phone or a laptop and marks a whole group in one action. A student sees every lesson, the numbers behind the attendance percentage, how many absences remain, and can object to a mark. Requirements: FR-127 to FR-137, FR-381.

## Read

- `documentation/product/excused-absence.md` (sections "Attendance" and "What an order does")
- `documentation/security/access.md` (who may mark, what needs a fresh passkey check)
- `documentation/web/design.md`
- `documentation/web/architecture.md` (BFF, data layer, errors)
- `documentation/product/specification.md` (index of FR-127 to FR-137, the attendance requirements)

## Do

1. Read the OpenAPI file of `core` first. The target design names `POST /lessons/{id}/marks` (whole group in one call, revision checked) and `GET /runs/{run}/attendance?view=matrix` under `/api/academics/v1`. Use the names that T-056 really shipped, and the generated client of T-070. Write no type by hand.
2. Add read views in `web/apps/app` by the pattern of T-073: `GET /api/views/lesson-attendance/{lessonId}`, `GET /api/views/run-attendance/{runId}` and `GET /api/views/my-attendance/{runId}`. A view returns names the viewer may see and never shows an id. Add one row for each view to the access table.
3. Teacher, lesson list:
   - the entry point is "today" on the home page and in the course; it opens the lesson that runs now or the next one;
   - "All present" fills the list, then single students are set to `late` or `absent`; one button saves all of it in one request with an idempotency key;
   - an order cover is shown as "excused by order", with number and date. It is a label. The screen has no control that sends `excused`;
   - a student who made up a missed practice with another group is a separate confirmed record. Offer it as its own action, not as a mark in this list.
4. Teacher, correction: changing a saved mark opens a field for the reason. When the service answers 401 `insufficient_user_authentication` (a correction later than 48 hours, design value), ask for the passkey and repeat the same request. Show the history: every mark with author, time and reason.
5. Teacher, matrix: students by lessons for the course run. A held lesson without marks says "not marked" in words and has a link to the list. Cancelled lessons and holidays are visible and marked as not counted.
6. Student page: one row per lesson with state and room, then the calculation in words and numbers (present, late, excused, absent, counted lessons, value of a late mark, threshold, lessons that can still be missed). With zero counted lessons show "no data", never 0 % or 100 %. "What if I miss this lesson" shows the percentage that the service returns for it and names a defence booked in that lesson (FR-381).
7. Student objection: a button on one lesson opens a short text field and sends the objection of T-056. The state of the objection stays visible to the student and appears in the teacher's list.
8. Handle the states: saving failed (the chosen marks stay on the screen with "not saved" and a retry with the same key), 412 because an assistant saved first (show both versions and let the teacher choose), lesson cancelled while the list is open, teacher without access (404 page).
9. Put all texts into the message files in Kazakh, Russian and English. Follow `.agents/skills/design-web-screen/SKILL.md` and look at the pages at 360, 768 and 1440 px.
10. Without a network (FR-135): a list that is already open stays usable. Keep the list and the chosen marks in IndexedDB, encrypted with a key that is deleted at sign-out, and delete them after the confirmation. Send them later with the same idempotency key, the time of marking and the time of sending. Show "not sent yet" until the server confirms. If somebody saved the list in the meantime, step 8 decides.

## Done when

- A Playwright test marks an invented group of 30 with one save request and two single changes. It fails today, because no attendance screen exists.
- A component test proves that no control of the teacher screen can send the value `excused`, and an API test through the BFF gets a refusal when the value is forced.
- A correction without a reason cannot be sent, and a correction of a mark that is 49 hours old asks for the passkey.
- The student page shows the same percentage as a hand calculation for the example in `excused-absence.md`: 75 % before the order, 90 % or 88.2 % after it, depending on the rule of the university.
- A student who joined in week 5 sees no lessons of weeks 1 to 4 in the calculation. With no counted lesson the page shows "no data".
- With the network off, "not saved" is visible, nothing is lost on the screen, and the retry creates one set of marks.
- axe reports no violation on the three pages. The list can be marked with the keyboard only, and each state has a word or an icon beside the colour.
- The page source and the API answer for a teacher contain no reason of an excuse and no link to a document.
- Marks made without a network arrive exactly once after the reconnect, also after a reload, with both times.
- The forecast for a missed lesson equals the percentage after the lesson is really marked as absent.

## Do not

- Do not let QR codes, the defence queue, MCP, CLI or the bot write marks.
- Do not calculate the percentage in the browser. The service calculates, the page shows.
- Do not write "not admitted to the exam". Admission is a decision of a person, see T-065.
