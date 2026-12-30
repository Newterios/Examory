# T-115 #39: the rules detector keeps its false-positive rate on an unseen quiz or stays silent

Owner: Yerdaulet. Phase: 5. Depends on: T-025, T-113. Size: L. YouTrack: LMS-164 (related: LMS-49).

## Goal

The published rules flag at most the stated share of honest attempts on a quiz they have not seen, or the attempt gets the state "not enough data". #39 is rebuilt on that basis and merged.

Pull request: #39, draft. Branch `E-04-rules-scorer`, base `main`. It was cut from #31 and must go on top of #53 (branch `E-15-quiz-reference`), which T-025 has merged. Requirements: FR-360.

## Read

- `ml/experiments/calibration_poc/calibration.py` and `ml/experiments/calibration_poc/RESULTS.md` (branch `LMS-49-rule-calibration-poc`): rule C3 and its conditions
- `ml/service/detectors.py` and `ml/service/artifact.py` (branch `E-04-rules-scorer`)
- `ml/service/quiz_reference.py` (arrives with #53)
- `documentation/ml/serving.md`, section Certificates

## Do

1. Rebase on main. Expect about eight conflict hunks: README 1 (take this branch, then update), `__main__.py` 1 (pass scorer, metrics and references), `artifact.py` 2 (accept schema 1 and 2, check both models), `processor.py` 1, `scoring.py` 3 (v2 reader, loop over both models, then `per_question` for the published one). A clean text merge still leaves 7 failing tests: the fixtures of #42, #52 and #53 know only the forest, and `finish()` has a new argument `scores`.
2. Defect E04-1, `ml/service/detectors.py:13`: `DEFAULT_MODEL` publishes rules whose ranks and cutoff come from the synthetic generator. On 20 simulated quizzes they flag 25.9 % of honest attempts, worst quiz 38.2 %. Replace this with C3: ranks and cutoff from the quiz's own earlier attempts, one-sided tails as in `SUSPICIOUS_TAIL`, one half of the groups for ranks and the other half for the cutoff.
3. Choose the threshold with an order statistic. Fix target 5 % and confidence 95 % first. For `n` calibration scores take the largest `k` with `P(Binomial(n, 0.05) <= k) <= 0.05`; the threshold is the score with rank `k + 1` from the top, and only a strictly higher score is flagged. No such `k` means no threshold. Keep `nonconform` as a cross-check only: it certifies all thresholds at once and needs about 593 scores for 5 %.
4. Use one attempt per student for calibration. The 240 students of the study had 3 attempts each. With one attempt, 240 students were silent in 6 of 10 quizzes. Keep the limit of 240 students unless the study of step 7 supports a smaller one.
5. Defect E04-2, `ml/service/artifact.py:70-72`: `verify()` accepts a cutoff above 1.0, the highest possible rule score, so the detector can never fire and the service starts. Refuse it at start for a fixed model. For a quiz reference store "not enough data" and log the reason.
6. Store a certificate per reference: method, target, confidence, threshold as an exact hexadecimal float, students, groups, quizzes, contamination note, valid until. Put its id, the reference size and the expected range into the evidence as optional fields. Follow the skill `change-contract`.
7. Follow hypothesis H4 in `ml/PROTOCOL.md` (added by T-113). Run the study in `ml/experiments/certified_threshold/` with seeds 4001 to 4020: C0 to C3 and the gain rule of `ml/experiments/behavior/jump.py`; 30, 60, 120, 240, 480 and 960 students; 0, 1.67, 5 and 12 % cheating in the reference; whole quizzes left out. Compare the own quiz with pooled earlier quizzes, where the quiz is the unit.
8. Keep confirmed attempts in the reference by default. Teachers review only the highest scores, so removing them lowers the threshold. #53 removes them: make this an option that is off, and test 10 % wrong confirmations.
9. Pass `ANOMALY_PUBLISH_MODEL` in `docker-compose.yml`. Label a demo reference as simulated in evidence and on the screen.
10. Update the README and `documentation/ml/results-today.md` from the generated tables. Ask for the merge.

## Done when

- [ ] Regression test: an artifact made with `ANOMALY_STUDENTS=120` and cutoff 1.0000000000000002 is refused at start (fails today).
- [ ] Unit test of the threshold: 58 scores give none, 59 give `k` = 0, 240 give `k` = 6. Ties never raise the rate.
- [ ] The table shows mean and worst-quiz rate, share of quizzes above 5 %, recall and silent quizzes, all with intervals, and answers H4 with yes or no.
- [ ] A certificate saved and loaded again changes no decision, also for a score equal to the threshold.
- [ ] A quiz below the limit ends in `not_enough_data`, publishes nothing, and `/metrics` counts it.
- [ ] With 10 % wrong confirmations the false-positive rate does not rise above the target.
- [ ] Replay parity (`ml/replay/parity.py`) passes with the published model.
- [ ] CI is green, a teammate has reviewed, and #39 is merged after the owner's yes.

## Do not

- Do not edit `ml/anomaly/`. Import it.
- Do not call the measured rate a guarantee for each new quiz. That needs dozens of quizzes.
- Do not use the M4 scenario as proof of calibration. It passes with extra flags on ordinary students.
