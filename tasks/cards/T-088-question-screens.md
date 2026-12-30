# T-088 Students answer and teachers build the seven question types on accessible screens

Owner: Syrym. Phase: 3. Depends on: T-086, T-087. Size: L. YouTrack: LMS-137.

## Goal

A teacher creates, checks, publishes and assigns a quiz with all seven question types without calling the API by hand. A student answers every type with mouse, touch or keyboard on a phone and on a laptop. Requirements: FR-262, FR-278.

## Read

- `documentation/product/exams.md` (life of an exam, client, fairness)
- `documentation/product/assignments.md` (section "Question types")
- `documentation/web/design.md`
- `documentation/web/architecture.md` (exam client, accessibility, tests)
- `documentation/web/references.md` (references for quiz taking)

## Do

1. Make one shared package, proposed `web/packages/questions`, with two components per type: `Renderer` for the student and `Editor` for the teacher. `web/apps/exam` uses only the renderers, `web/apps/app` uses both. Load editors only on the authoring route.
2. Types from T-087: choice (one, several), numeric with unit, short text, matching, ordering, gaps, table. Read content, limits and named rules from the JSON Schemas that `exam` serves. An unknown type shows "this question cannot be shown here" and blocks nothing else.
3. Renderer rules:
   - an answer goes to the log of T-086 only when it has settled: 800 ms after the last change, or on question change, submit and page hide;
   - every drag has another way: matching with select lists, ordering with "up" and "down" buttons and keys. Moves are announced to a screen reader;
   - numeric fields accept a comma and a point, use the right phone keyboard and never change what the student typed;
   - gaps are labelled "gap 1 of 4", and a table has real row and column heads;
   - after a question change the focus goes to the heading of the new question;
   - the partial credit rule is written beside the points before the first answer.
4. Resume at the first question without an answer. One question per page, then the check page of T-086.
5. Teacher, quiz editor in `web/apps/app`: list of own quizzes with state, new draft, questions with editors, drag or buttons for the order, points, topic, time limit, attempts, when score, key and comments become visible (three separate settings), text in one language with others optional. Saving a draft uses `If-Match`; on 412 show both versions.
6. Validation messages of the service stand at the field they name (`errors[].field`, for example `questions[3].options[1].text`), with a list at the top that jumps to them.
7. Test attempt: before publishing or opening, the teacher takes the quiz in the real exam client. If `exam` has no trial attempt yet, add it there with a review by Aitbek: a flag `trial` on the attempt, only for a teacher of the course run, no event on `lms.quizzes`, no proposal to `gradebook`, no row in statistics, delete button.
8. Publish shows what can no longer change. Assign: groups of the run, opening and closing time with the time zone, a warning when the window is shorter than the time limit, on a holiday, or crosses another exam of the same group. After publication the window is a change set (T-055).
9. Correction of a wrong question: the page for the preview of T-087 with old and new points per student, the reason field and the step to publishing.
10. Texts in three languages. Real, invented content in the fixtures: long Kazakh words, formulas as text, code in monospace.

## Done when

- Playwright: a teacher creates a quiz with one question of each type, runs a trial, publishes and assigns it; a student finishes it. It fails today, because the client has no screen to create a quiz.
- The same student run passes with the keyboard only, and again at 360 px and at 200 % zoom without sideways scrolling.
- axe reports no violation for each renderer and each editor, in the states empty, answered, error, read-only and offline.
- For each type the keyboard run and the pointer run with the same answer give the same stored answer and the same `answers_changed`.
- A reload in the middle of matching and ordering shows the settled answer again.
- A trial attempt leaves no event on `lms.quizzes`, no proposal and no line in the attempt list for statistics.
- A student account that opens an authoring address gets the "not found" page, and the exam bundle contains no editor code. The bundle stays under 110 KB of compressed JavaScript.
- A network log of a student attempt contains no key, no rule name of a hidden match and no scoring data except the visible credit rule.

## Do not

- No question bank, pools or import: T-089. No code puzzles and UML: T-085.
- Do not score or check answers in the browser, also not in the trial.
- No HTML input in questions. Text, code and images from `files` are enough.
- Do not show risk signals on these screens.
