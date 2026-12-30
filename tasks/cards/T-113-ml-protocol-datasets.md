# T-113 ML questions, metrics and data licences are fixed before the first new run

Owner: Yerdaulet. Phase: 5. Depends on: T-029. Size: M. YouTrack: LMS-162.

## Goal

Before any new experiment runs, the repository states what is asked, on which data, with which metric and what counts as failure. A loader knows where each dataset may be used and stops when somebody tries another place. Requirements: FR-367.

## Read

- `documentation/ml/plan.md`: research lines, hypotheses H4 to H7, questions of a reviewer
- `documentation/ml/results-today.md`: limits of H1, H3 and C3
- `documentation/ml/modal.md`: data rules
- `ml/experiments/calibration_poc/PROTOCOL.md` (branch `LMS-49-rule-calibration-poc`, enters main with T-029): a good example of a protocol
- `ml/datasets/download_pan.py` and `sim/params/mechanisms.json`

## Do

1. Write `ml/PROTOCOL.md`. For H4 (a rule keeps its false-positive rate on unseen quizzes), H5 (sequence model against C3 and the gain rule), H6 (multilingual text reuse) and H7 (grade suggestions) give: question, data, split, one primary metric, one decision rule, stop rule, what counts as failure. Copy the numbers from `documentation/ml/plan.md`.
2. Fix the seeds: 4001 to 4020 for the new test worlds. Seeds 42 to 61, 1001 to 1020, 3001 to 3020 and 3101 to 3110 were already seen, so they serve development only.
3. Make the quiz the unit. Attempts of one quiz share its difficulty and time limit, so 300 students from 5 quizzes are 5 draws. Report the rate of every left-out quiz and the share above 5 %.
4. Define the adversary who knows the method: paces answers, makes a few mistakes on purpose, changes nothing late. State its parameters for the simulator; T-117 builds it. Report its recall in the main table.
5. State how precision is given: only from a recall and a false-positive rate measured at the same threshold, for 1, 5 and 12 % cheating, with intervals. A recall at 5 % must not be joined with a rate of 1 %.
6. State the repeated error: with independent errors an honest student with 40 quizzes at 5 % gets at least one false mark with a chance of 87 %. Each study reports how often the same honest student is marked again, without names.
7. Add a table of human labels per line: hours, who gives them, needed by when, and what is not claimed without them. Unknown persons are "open".
8. Correct the EdNet figures: KT1 has 95,293,926 rows of 784,309 students and no revisions, KT2 has 56,360,602 rows of 297,444 students and is the first level with answer changes, KT4 has 131,441,538 rows of 297,915 students. Do not join the row count of KT4 with the student count of KT1.
9. Write `ml/datasets/catalogue.yaml`. Fields: name, source URL, revision, SHA-256, size, licence, `licence_class` (`open`, `share_alike`, `non_commercial`, `ask_first`, `student_restricted`), `allowed_places` (`local`, `modal`, `kz_only`), checked on, note. Fill it for every set named in lines L1 to L10. A licence that nobody confirmed is `ask_first`; this is so today for `emip-mglnrt`, Project CodeNet, KazParC and NIRVANA.
10. Write `ml/datasets/loader.py` with `open_dataset(name, place)`. It checks digest, licence class and place, and raises an error before any byte is copied. `student_restricted` allows only `kz_only`, and no option overrides it. A set that is not in the catalogue cannot be opened. `ask_first` stops until the entry names the permission.
11. Let CI validate the catalogue against a schema and run the loader tests.

## Done when

- [ ] `ml/PROTOCOL.md` has exactly one primary metric and one decision rule for each of H4 to H7 (fails today, the file does not exist).
- [ ] The protocol is merged before a results file of T-115, T-117, T-118, T-119, T-126 or T-128 exists. The history of git shows the order.
- [ ] Tests: one changed byte stops the loader; a `student_restricted` fixture with place `modal` or `local` stops; an unknown name stops; an `ask_first` set stops.
- [ ] Every dataset that code under `ml/` opens is in the catalogue. A test compares the two lists.
- [ ] A sentence near the top says which results are simulated.
- [ ] The two other team members have read the protocol, noted in the pull request.

## Do not

- Do not start an experiment or a paid job in this task.
- Do not edit `ml/anomaly/`, `docs/11_paper/` or `ml/experiments/inflation/results/`.
- Do not commit datasets, samples of real people or access tokens. Links and digests are enough.
- Do not accept the terms of a dataset for the team. List them and ask the user.
