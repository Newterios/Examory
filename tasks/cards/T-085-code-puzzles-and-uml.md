# T-085 Code puzzles and UML diagrams work in the browser

Owner: Syrym. Phase: 3. Depends on: T-053, T-088. Size: L. YouTrack: LMS-138.

## Goal

A teacher can ask students to order code blocks, to predict what a program prints, and to draw a UML diagram. The student does all of it in the browser, with the keyboard if needed, and a reload loses no saved work. Requirements: FR-125.

## Read

- `documentation/product/assignments.md` (question types, assignment kinds, rubric)
- `documentation/product/exams.md` (client that survives a lost connection)
- `documentation/architecture/services/quizzes.md` (the present question model that `exam` grew from)
- `documentation/architecture/files.md`
- `documentation/web/design.md`

## Do

Two question types in service `exam`, as packages of the registry from T-087:

1. `parsons` (ordered code blocks). Content: blocks with id, text and language for highlighting, false blocks, a flag whether indentation counts. Key, in the separate key table: one or several correct orders, each with indentation levels. A declared set of orders is a list or a partial order ("block 3 before block 5"). Scoring: full points for any declared order; the partial credit rule is one of the named rules of T-087 and is visible to the student before the attempt.
2. `tracing` (predict output or variable values). Content: code and named fields. Key: one or several expected values per field with a named match rule (exact, trimmed lines, number with tolerance). No regular expression written by a teacher.
3. Neither type runs code. Both are scored inside `exam` and need no sandbox.
4. Each type brings its JSON Schema, validation, key filter, canonical answer form for `answer_hash`, and the scorer state `not_assessed`. Define the hash form in `docs/03_architecture/events.md` through `.agents/skills/change-contract/SKILL.md`.
5. Validation refuses: an order that names an unknown block, a false block inside a correct order, two blocks with the same text where only one is accepted (a student cannot tell them apart), more than 30 blocks (proposed limit).
6. Add renderer and editor to the shared question package of T-088 under `web/packages/`. Moving a block works by drag, by "up", "down", "indent", "outdent" buttons and by keys, and each move is announced to a screen reader. Several moves within 800 ms are one saved answer.

UML as an assignment kind:

7. Add kind `uml` to the assignments of `core` (module `academics`). The schema `submission.created.v1` lists only `text`, `file` and `code`, so extend it through the contract skill, consumers first. Embed `@tumaet/apollon` (MIT) in a component that loads only on this screen. The npm package was at 5.7.0 on 28 December 2026; version 5.7.1 belongs to the desktop app and does not install. Check the current version and its API first.
8. The teacher chooses the allowed diagram types. Start with class, use case, activity and sequence diagrams, and test each one.
9. Save two things for each attempt: the model as JSON and a picture as SVG. The model is the truth. On the server check the JSON against a size and element limit, and clean the SVG with an allowlist of elements and attributes: no script, no event attributes, no `foreignObject`, no external references. Store both through service `files` with purpose `submission`.
10. Show the picture only through an `img` element from the file host, never as inline SVG. The grading screen opens the model read-only beside the rubric.
11. Drafts: save to the server a few seconds after a change and at page hide, with a version number. On the device keep unsent changes until the server confirms. After a reload offer the newer one. A second tab is read-only.
12. Give a text view of the diagram (list of elements and relations) for screen reader users and as an input path that needs no mouse.

## Done when

- A table test with at least 20 cases per type covers several correct orders, wrong indentation, false blocks, empty answer, Kazakh letters in code comments and Windows line ends. It fails today, because neither type exists.
- A property test over random questions finds no part of the key in any student response.
- Playwright finishes a mixed quiz with both types by keyboard only, and drag and keyboard give the same saved answer and the same number of answer changes.
- An attempt with these types gives the state "not assessed" and no behaviour signal.
- A diagram of each of the four types opens again without a difference in its JSON.
- Killing the tab after "saved" is shown and opening the page again restores the diagram.
- A test set of SVG files with scripts, event attributes and external links comes out clean or is refused, and nothing runs in the browser.
- A `uml` submission has a receipt, an attempt number and the late rule like every other kind.
- axe reports no violation on the four new screens, also at 360 px.

## Do not

- Do not grade diagrams automatically and do not compare them for similarity in this card.
- Do not run assembled code from a puzzle. That needs the runner of T-091 and would be a new card.
- Do not send puzzles or diagrams to a language model.
