# T-028 #46: Moodle exports convert into files that the frozen pipeline accepts

Owner: Yerdaulet. Phase: 0. Depends on: T-002. Size: M. YouTrack: LMS-77 (related: LMS-41, LMS-36).

## Goal

The School can hand over pseudonymised quiz logs, and the converted file passes through the frozen reader without manual work. Bad rows are skipped and counted. Real logs are the missing evidence for H1.

## Read

- `ml/moodle/convert.py`, `ml/moodle/README.md`
- `ml/anomaly/features.py` (`read_attempts`, `ANSWER_KEYS`, `SUBMIT_KEYS`)
- `ml/anomaly/split.py` (`create_manifest`)
- `ml/ednet/convert.py` (columns `is_anomaly` and `anomaly_type`)
- `documentation/security/privacy.md`

## Do

Branch `E-20-moodle`, base `main`. First bring `origin/main` into the branch (`git merge origin/main`): the board, the rules, `scripts/ai/` and the git hooks come from there.

1. Exact v1 keys. `quiz.submitted` carries the extra key `reason`, and the reader stops with "Unsupported quiz payload schema/version" for every file. Write only the seven keys of `SUBMIT_KEYS`. Count the reasons in the report.
2. Labels. The split step needs them. Write `is_anomaly=0` and `anomaly_type=none` as in `ml/ednet/convert.py`, and say in the README that this means "no label known", so the file can give alert rates and no recall.
3. One attempt must not stop the file. The reader wants every question answered, `max_score` equal to the number of questions, and it raises for the whole file. After building the events of one attempt, pass them alone through `read_attempts`. If it raises, drop the attempt and count it by reason: `unanswered_question`, `weighted_score`, `no_display_time`, `other`. The option `--score-scale 100` makes every attempt weighted, say so in the README.
4. Bad source rows. A missing group, an empty option list or a save one second after the finish stops everything today, without the row number.
   - Skip the attempt, count the reason, print file and line number, never an identifier.
   - A cleared answer (`[]`) makes the attempt unsupported, it is no error.
   - A save up to 2 s after the finish is set to the finish time and counted, later ones skip the attempt.
   - A missing column, an unreadable file or a duplicate attempt id still stops the run.
5. Display time. Without `shown` all answers are dropped. Order of sources: the observed time; else the page view from the quiz log; else the previous save on the same page or the start of the attempt. Count the last two as `approximate` and write their share into the report. If no attempt is usable, exit with code 1 and say that display logging must be switched on before the exam.
6. Groups. Moodle groups belong to a course, and the split step refuses a student with two groups. Ask for the academic group. When a student has two, print the number of such students and stop, unless `--one-course` was given with a single course.
7. `answer_hash`: join the option ids with a line feed, the form that #31 adds to the contract. The converter uses a comma.
8. Remove the temporary file when writing fails. It holds converted data.
9. Report file `<output>.report.json`: counts read, converted, skipped by reason, share lost, shares of approximate times. No identifiers, no file names of the School. A share lost above 10 % prints a warning, because silent exclusion would bias H1.
10. SQL: `ml/moodle/sql/attempts.sql` and `responses.sql`, read-only, with the quiz ids as parameter. They use the Moodle tables for quiz attempts, question attempts, steps, step data and the standard log. Check the names against the schema documentation of the Moodle version the School runs, and write this version into the header. Ask the owner for the version if nobody knows it.
11. Draft data agreement `ml/moodle/data-agreement-draft.md`, one page: purpose, fields asked for and fields not asked for, who holds the key, conversion inside the School's network, storage in Kazakhstan, retention, deletion, contact. Mark it as a draft for the School's lawyer. The key holder is not a member of the ML work.
12. Move the test to `ml/tests/test_moodle.py`, so CI runs it.

## Done when

- Test: a synthetic export with six groups goes through `convert`, `read_attempts` and `create_manifest` without an error. Today the first call of `read_attempts` stops.
- Test: one good attempt, one with an unanswered question, one without a group and one with a cleared answer give one converted attempt and three counted reasons.
- Test: a file without any display time and without a log exits with code 1.
- Test: two runs with one key are identical, another key changes all ids, and no source id, name or address appears in output, report or messages.
- Test: a student with two groups gives the clear message of step 6.
- The SQL files were run on an empty Moodle database of the named version, or the pull request says that this was not done.
- #46 is merged after the owner's yes.

## Do not

- No real export in the repository, in CI or on a laptop. Only invented rows.
- Do not change `ml/anomaly/`. Weighted and partial attempts go through the v2 reader of T-025 later.
- Do not contact the School. The owner sends the request.
