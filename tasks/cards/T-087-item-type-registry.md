# T-087 Seven question types share one server interface and a wrong question can be corrected

Owner: Aitbek. Phase: 3. Depends on: T-043, T-049. Size: L. YouTrack: LMS-136.

## Goal

A new question type is one Go package, without a change in the attempt logic. Seven types work through the API of service `exam`: choice, numeric, short text, matching, ordering, gaps, table. After an exam a teacher can void a wrong question or accept a further answer, sees the effect on each student, and publishes the new points through the ledger. Requirements: FR-253 to FR-255, FR-260, FR-278, FR-279.

## Read

- `documentation/product/assignments.md` (section "Question types")
- `documentation/product/exams.md` (section "Fairness")
- `documentation/architecture/services/quizzes.md` (model, tables and rules that `exam` inherits)
- `docs/03_architecture/events.md` (counting conventions of `quiz.answered` and `quiz.submitted`)
- `documentation/security/grade-ledger.md`
- `documentation/ml/serving.md` (states "not enough data" and "not assessed")

## Do

1. Present state, from #31: `domain/quiz.go` knows only `Question` with `Options`; `domain/attempt.go` has `canonicalSelection`, `AnswerHash` and `score()` with full points or none; the key is the column `question_options.is_correct` beside the text; the trigger `quizzes_guard_content` refuses every change of a published quiz. T-048 moved this code to service `exam`.
2. Define the interface of a type: name and version, JSON Schema of content, key and answer, `Validate(content, key)`, `Canonical(answer)`, `Score(content, key, answer, rule)`, `StudentView(content)` without the key, `ScorerSupport()`. Register types in one map in code. An unknown type is an error at start and at save.
3. Tables by migration: `item_version` (immutable after first use, content JSON per language), `item_key` in a separate table with its own database role, so the code path that builds student responses cannot read it. Move the present choice questions with an idempotent migration that keeps all ids.
4. Kazakh, Russian and English texts of one question share one key, one id and one statistic. A change of language during an attempt keeps the answer.
5. Implement the types:
   - choice: named rules `all_or_nothing` (as today) and `partial` (right minus wrong, never below zero);
   - numeric: decimal arithmetic, absolute or relative tolerance, optional unit from a list. Accept `1,5` and `1.5`, a leading plus, a no-break space as separator of thousands, and the Unicode minus;
   - short text: named match rules (exact, ignore case, ignore spaces and punctuation, list of accepted answers). Normalise to Unicode NFC. Fold case with a Unicode library, test `Ә Ғ Қ Ң Ө Ұ Ү Һ І`. Do not merge Kazakh and Russian letters silently. No regular expression from a teacher;
   - matching, ordering, gaps, table: one pairing engine with points per element and the same two named rules.
6. Points are integers in thousandths inside the service. Round once, at the total of the question. The rule is part of the question and visible to the student before the attempt.
7. Events: add an optional `item_type` to `quiz.answered` and define the canonical answer form for `answer_hash` of each type in `events.md`. The hash of choice answers stays byte for byte as it is. `quiz.submitted` v1 has an integer `score`; partial points need version 2 with thousandths and 30 days of both versions. Follow `.agents/skills/change-contract/SKILL.md`: schema first, consumers before the producer.
8. Scorer support: only the present choice type is supported. The scorer leaves other types out of its features, and an attempt without enough supported questions gets the state "not assessed" in `ai.assessment_state`.
9. Correction after use, web only, teacher of the course run, reason required: `void` (points leave score and maximum, or everybody gets the points; the teacher chooses) or `accept_also` (a further key). It writes a new scoring version; content and old key stay unchanged.
   - Preview: old and new points for each student, count of changed attempts, changes over the pass mark first.
   - Apply: the new points go to `gradebook` as proposals bound to the scoring version. The teacher publishes with the passkey step of T-043. Where a grade is already published, the correction path of T-044 with a second person applies.
   - Running attempts are not touched. Tell the anomaly scorer about void questions so they leave its features.
10. Release settings of a quiz (FR-278): score, correct answers and comments. Each one is visible after the hand-in, at a set time, or when the teacher releases it. One function builds every student answer from these settings. A release of the score is published with the event that `documentation/architecture/events-and-apis.md` names in its table of gaps.

## Done when

- All present tests of the attempt logic pass unchanged, and a replay of old answers gives the same `answer_hash` and the same scores.
- A type added in a test package works in create, publish, attempt and scoring without a change outside its package. It fails today, because options are built into `Question`.
- Every type has at least 20 table cases, with Kazakh and Russian input, comma decimals, units, empty and oversized answers.
- A property test over random questions of all types compares each student response with the key and finds no part of it. The role of the student path gets "permission denied" on `item_key`.
- Points do not depend on the order of options, on repeated requests or on the language.
- Voiding one question in an invented quiz with 300 attempts shows 300 correct lines in the preview, creates proposals and changes no published grade by itself.
- MCP, CLI and bot tokens get the refusal of the access table on the correction routes and on all routes with keys.
- An attempt with unsupported types gives "not assessed" and no signal.
- Score, correct answers and comments can each be released alone, and a student answer before a release contains none of them.

## Do not

- No screens (T-088), no question bank and no import (T-089), no code puzzles (T-085).
- No question type that runs code of an author or a student.
- Do not edit `ml/anomaly/`; it is frozen for the article.
- Do not recalculate a published grade silently.
