# T-089 A teacher keeps a question bank, draws equal variants and imports old questions

Owner: Yerdaulet. Phase: 3. Depends on: T-058, T-087. Size: L. YouTrack: LMS-139.

## Goal

Questions live in banks with topics and versions and are used again in several quizzes. An exam draws from pools, so students get different questions of the same type and points, and each set can be repeated exactly. Moodle XML, GIFT and QTI files come in with a preview that lists every part that did not fit. This closes FR-11 of the technical specification. Requirements: FR-257, FR-258, FR-261.

## Read

- `documentation/product/exams.md` (sections "Preparation", "Fairness")
- `documentation/product/assignments.md` (section "Question types")
- `documentation/architecture/services/quizzes.md` (tables `variants`, `variant_questions`)
- `documentation/architecture/files.md` (quarantine and sandbox)
- `documentation/security/access.md`

## Do

1. Present state from #31: a question belongs to one quiz (`questions.quiz_id`), `BuildQuiz` makes exactly one variant, `VariantFor` rotates by attempt number, and composite foreign keys allow a variant only questions of its own quiz. T-087 added `item_version` and `item_key`.
2. Migration in `exam`: `bank` (course or owner, title), `bank_item` (bank, item, topics, difficulty, archived), `pool` (quiz, name, how many to draw, points for each drawn question, filter by topic, difficulty and type), `external_ref` (kind `moodle_xml`, `gift` or `qti`, external id, item, import run), `import_run` (file hash, author, counts, state). Replace the composite foreign key so that a variant refers to `item_version`.
3. A quiz stores the version of a question, never "the newest". An edit in the bank makes a new version. Drafts show "a newer version exists" with a diff; published quizzes keep theirs.
4. Rights: teachers of the course run read and edit its bank; an own private bank belongs to its owner. Sharing between courses is a copy. Banks and keys are closed for MCP, CLI, bot and students (404).
5. Draw at preparation (T-048), before the start:
   - input: quiz version, pool definition, student, attempt number and a secret seed of the quiz; store the seed and the resulting list with the attempt;
   - every student gets the same number of questions, points and types from each pool. Balance how often each question is used;
   - the same input gives the same set. A reload or a second preparation changes nothing;
   - a pool with too few questions is refused at publication, with the pool name and the missing number;
   - groups that write at different hours can use different pools, or a list "not used by group X";
   - `variant_id` in `quiz.started` and `quiz.submitted` identifies the stored set, so analytics can group by it. Check with the consumer in `analytics` what it expects when almost every set is unique, and add an optional list of item versions through the contract process if it is needed.
6. Replace a leaked question for students who have not started: a teacher's action with a reason, FR-280.
7. Import in two steps, `POST /api/quizzes/v2/banks/{id}/imports` and an apply call bound to the hash of the preview:
   - upload through `files`; parsing runs in the one-use container of T-058 without a network, with limits for size, depth, number of questions and unpacked size;
   - start with Moodle XML, then GIFT, then QTI 1.2 and 2.x packages;
   - map to the seven types and named rules. Everything else is listed with its question name, line or element and the reason. Examples: calculated questions, essay (until T-154 is on main), a regular expression answer, penalties per try, embedded scripts;
   - clean HTML to the text format of T-087. Embedded images go through `files`;
   - the preview shows new, changed, unchanged and refused questions. Nothing is stored before apply;
   - a second import updates by external id. GIFT has no id for each question, so use a hash of the category path and title, and ask when two are equal.
8. Screens: bank list with filter, question history, pool editor with a sample draw, import with preview. Use the editors of `web/packages/questions` if T-088 is on main; otherwise deliver the API and leave a card for the screens.

## Done when

- Two quizzes use one bank question; editing it changes neither of them. It fails today, because a question belongs to one quiz.
- A property test over 1,000 random pools: same number, points and types for each student; the same seed gives the same set; no duplicate inside a set; inside one preparation run the usage of the questions in a pool differs by at most one when the numbers allow it.
- A test proves that no draw and no import code runs during an attempt.
- One invented file per format goes through preview and apply. A second import reports zero changes. A changed question gives one new version.
- Files with external entities, a deep nesting, a decompression bomb, links in the archive and script text are refused or cleaned, and the service stays up.
- Every question of a test file is either imported or on the list with a reason; the sum is checked.
- 1,000 questions with preview take at most 30 s (target); the measured time is in the pull request.
- Student, foreign teacher, MCP, CLI and bot get 404 on all bank and import routes.

## Do not

- No questions with parameters made by a script (FR-259). They need the runner of T-092. The requirement stands in `documentation/product/ideas.md`.
- No export to QTI and no sharing with other universities.
- Do not put real exam questions into the public repository. Fixtures are invented.
- Do not decide about a variant leak here; that is T-112.
