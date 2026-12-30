# T-029 #51 (contains #47) and #55: behaviour studies use 20 seeds and the model cards match them

Owner: Yerdaulet. Phase: 0. Depends on: T-005, T-027. Size: L. YouTrack: LMS-78 (related: LMS-41, LMS-49).

## Goal

False positives by group of students and the rule for score gains are reported over 20 simulated worlds with intervals. The wrong statement about slow students is gone. The model cards name the limits that matter. The calibration study of LMS-49 is in `main`.

## Read

- `ml/experiments/behavior/study.py`, `ml/experiments/behavior/README.md` (branch of #51)
- `ml/MODEL_CARDS.md` (branch of #55)
- `ml/experiments/inflation/results/tables/protocol.md`, `ml/experiments/inflation/results/tables/ednet.md`
- `docs/08_verification/verification_plan.md` (rules for intervals)

## Do

Three pull requests. In the branches of #51 and #55 first bring `origin/main` in (`git merge origin/main`): the board, the rules, `scripts/ai/` and the git hooks come from there.

A. #51, branch `E-17-gain-rule`. It already contains both commits of #47, so close #47 with a link after the merge.

1. Extend `study.py`: `--seeds 42-61 --sim-binary <path>`. For each seed generate the world with the options of the README in a temporary folder, check the digests, compute both tables, delete the world. The old call with `--world-dir` stays for one world. Seed 42 must give the committed numbers again.
2. Write one JSON with the counts of each seed to `ml/experiments/behavior/results.json` and let the script build `results.md` from it.
3. Group table: pooled counts over seeds, rate, exact 95 % interval, and a bootstrap over seeds and whole groups. The review got these pooled numbers, use them as a check:
   - forest: fast and strong 123 of 1,015 (12.1 %), all ordinary 4.2 %;
   - rules: fast and strong 78 of 1,015 (7.7 %), slow 186 of 3,169 (5.9 %), all 564 of 12,675 (4.4 %);
   - for the rules the difference between the two groups is 1.8 points with an interval of 0.01 to 3.7, so the order is weakly supported. Write it like this.
4. Remove the generated sentence "slow had the highest subgroup FPR" for the rules. It came from seed 42 alone (10 of 165). Text about the highest group appears only with the interval of the difference.
5. Gain rule: quote the mean over 20 seeds. The headline "+33.33 points" is one seed with weak baselines. Check values: recall 57.1 % (339 of 594) against 32.2 % for the rules and 19.4 % for the forest, mean advantage 24.8 points, range 7.4 to 43.2.
6. False alarms of the gain rule: 4.1 % on average, above 5 % in 7 of 20 seeds, highest 9.6 %. Report the spread and add a second threshold with a margin, chosen on validation only.
7. Add the row for proxy test-takers: 26.2 % (69 of 263) against 12.5 % and 6.5 %. This is the case on which H1 failed.
8. State the assumptions that help the rule: only the last of three sittings is dishonest, all sittings use the same form, a first attempt gets no judgement.
9. README: `ml/requirements.txt` in place of `ml/service/requirements.txt`. Check that `test_jump.py` appears in the CI log, and add a test for the pooled counts with two tiny worlds.

B. LMS-49, new branch `LMS-49-calibration-poc` from `origin/main`: `git cherry-pick 274bfd0 508f9f7 f37e10f`. Three commits, only files under `ml/experiments/calibration_poc/`. The protocol was committed before the first run, keep this order and do not squash. Repeat the run and compare `results.json`. This pull request does not contain #39.

C. #55, branch `E-23-model-cards`, after A:

10. Rules card: replace the sentence about slow students by the 20-seed table and name both groups. Fast and honest students are the group of risk R3.
11. Rules card, two missing limits: with 12 % cheating attempts in the training data the comparison of H1 reverses (+21.4 points [15.6, 26.6] for the forest on peer copying), while at 5 % prevalence the rules stay ahead; rules fitted on the calibrated simulation flagged 21.0 % [19.8, 22.5] of real EdNet attempts at a nominal 5 %. Add: a threshold is set on ordinary behaviour of the course where it is used.
12. On unseen simulated quizzes the rules trained on the demo data flagged 25.9 % [24.4, 27.7] of ordinary attempts (LMS-49, candidate C0). Put this next to the 5.2 %.
13. Forest card: false-positive rate 5.0 % [4.4, 5.6] beside the recall of 27.8 % on the same 20 seeds.
14. MinHash card: no validated cut-off exists, use the wording of T-027.
15. Replace links to commits of unmerged branches by relative links. #39 and #53 are named as open work.

## Done when

- `python -m ml.experiments.behavior.study --seeds 42-61 --sim-binary <path>` rebuilds both files without a difference. Today the option does not exist.
- Every rate in `results.md` and in the cards has an interval and a count, or says why not.
- `git grep -n "slow students had the highest" -- ml` prints nothing.
- The calibration study in `main` has exactly three commits and its repeated `results.json` is identical.
- A second person compared each number of the cards with its source file and wrote this in the pull request.
- #51, the LMS-49 study and #55 are merged after the owner's yes, #47 is closed.

## Do not

- Do not add the gain rule or candidate C3 to the scorer. That is T-115.
- Do not edit `ml/experiments/inflation/results/` or `ml/anomaly/`.
- Call every number simulated. None of them says how often real students cheat.
- Do not quote the unverified 26 to 29 % of the demo model as a fact.
