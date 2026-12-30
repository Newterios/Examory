# T-117 A trained behaviour model is compared honestly with the simple rules

Owner: Yerdaulet. Phase: 5. Depends on: T-114, T-115. Size: L. YouTrack: LMS-166.

## Goal

The thesis can say with numbers whether a sequence model finds more than the calibrated rules at the same false-positive rate, or that the rules win. The model stays in shadow mode either way.

## Read

- `documentation/ml/plan.md`, line L1 and "What a reviewer will ask"
- `ml/ednet/README.md` and `ml/ednet/convert.py`
- `sim/internal/mechanism/bl.go` and `sim/params/mechanisms.json`
- `documentation/ml/modal.md`

## Do

1. Follow hypothesis H5, the seeds and the adversary in `ml/PROTOCOL.md` (added by T-113). Prepare EdNet KT2 in `ml/behaviour_model/data.py`: 56,360,602 rows of 297,444 students, the first level with answer changes. Map actions to quiz tokens with the logarithm of time. Split by student. The simulator is calibrated on one half of the EdNet users: train only on that half and keep the other half for evaluation. Mark the output `non_commercial`.
2. Feed no item ids. EdNet questions mean nothing at this university, and a new question has no id at all. Inputs are type, length, position, time limit, action, time and revision. Estimate item effects from the present cohort after the quiz closes, with shrinkage towards the mean.
3. Implement a causal transformer in PyTorch with heads for next action, answer and time. Sizes: 2M and 8M parameters with three seeds each, 30M once. The raw signal is surprise per event, adjusted for the speed of the student.
4. Run on the laptop with a tiny model, then the five-minute smoke run, then the training. The research note estimates 19.09 dollars and a cap of 24; replace this by the measured estimate. Every paid run needs the owner's yes.
5. Ablations on the 8M model: no time, no revisions, no item adjustment, no pre-training. Baselines: C3 from T-115, gain rule, Isolation Forest, lognormal response-time model.
6. Add the adversary of the protocol as a new mechanism in `sim/`, with its own parameters. Existing worlds must stay byte for byte equal; the golden test proves it.
7. Take every threshold with the method of T-115 on calibration quizzes. Never train or tune on injected labels: the paper of the team measured a loss of about 35 points for a classifier trained that way.
8. Evaluate on seeds 4001 to 4020 and on the held-out EdNet half. EdNet has no cheating labels, so its flag rate is a false-positive rate under a stated assumption.
9. Report in the main table: recall at a bounded rate of 5 % and 1 %, realised rate per quiz, recall by cheating type and for the adversary, the ablation without time, the group of fast and strong students, quizzes with questions nobody answered before, three seeds, cost. Give the difference to C3 and to the gain rule with a bootstrap interval.
10. Give precision only from recall and rate measured at the same threshold, at 1, 5 and 12 % cheating.
11. Train a second version without EdNet, from the simulator and sets with an open licence, and report the gap. The first version may never go into a commercial product.
12. Export the best model to ONNX, register it with T-116 when that is ready, state shadow. Write a model card.
13. Show an expected time range to a person only for questions that enough students answered.

The set `emip-mglnrt` has response times and flags but no order, answers or revisions, and no licence was found. Use it only with the author's permission and only as a test of the time part.

## Done when

- [ ] The results file is generated from `run.json` records with one command (fails today, no model exists).
- [ ] H5 is answered with yes or no: at least 10 points more recall and an interval above 0. If the rules win, the first paragraph says so.
- [ ] The main table contains the ablation without time, the fast and strong group and the adversary.
- [ ] No student is in two splits, checked by a test. Row counts match the source.
- [ ] Scores of ONNX and PyTorch differ by less than 1e-4 on 10,000 attempts.
- [ ] p95 of one attempt with 60 events on 4 CPU cores is measured. Target: below 50 ms.
- [ ] Actual cost stands beside the estimate in `ml/cloud/spend.csv`.
- [ ] The model card says shadow, and no teacher route returns a score. When T-116 is merged, the registry shows the same state.

## Do not

- Do not call simulated recall a detection rate for real students.
- Do not promote the model, whatever the result is.
- Do not add a language model over logs or a 100M model. The large one is later work.
- Do not commit weights or EdNet rows.
