# PoC protocol: does the rule detector hold its false-positive rate on a quiz it was not calibrated on?

Task LMS-49. Written on 22 December 2026, before the first run. Changes made after a run are listed in the last section.

## Why this component

The course MVP shows a teacher the attempts flagged by the quantile rules (H1, 14 November 2026). On 23 November the first run of those rules on the platform (pull request #39) flagged both crafted attempts of the M4 scenario and four of its eight ordinary attempts. The rules had been calibrated on the stage-1 generator, and all four extra alerts named one feature, the variance of answer times. If this happens in a real quiz, the teacher gets a list that is mostly noise and an ordinary student is put on it. The risk register rates this R3, and tasks LMS-47, LMS-49 and LMS-55 depend on the answer.

## Technical question

Which calibration keeps the false-positive rate of the rules at or below 5 % on a quiz the detector has never seen, and what recall is left?

## Candidates

A 2 x 2 design: where the reference comes from, and whether both tails of a feature count.

| ID | Reference and cutoff | Tails |
|---|---|---|
| C0 | Demo artifact: generator, 2,000 students, seed 42, cutoff chosen on the generator's validation cohorts. This is what #39 deploys | both |
| C1 | As C0, cutoff chosen again for the one-sided score | suspicious tail only |
| C2 | The quiz's own earlier attempts, no labels used. Half of the reference cohorts fit the ranks, the other half set the cutoff | both |
| C3 | As C2 | suspicious tail only |

Suspicious tail, fixed here: low for the mean, median, 10th percentile, final answer time and duration; high for the fast-answer share, answer changes (count and share), z-score, synchronous peers, answer agreement and rarity agreement. Variance of answer times, score, and the missing-value indicators have no suspicious tail and do not raise a signal under C1 and C3.

For C2 and C3 the cutoff is the smallest score such that at most 5 % of the calibration attempts reach it. Cheating attempts inside the reference stay there, because a real quiz has no labels.

## Data

- `examory-sim`, world `bl` (cheating simulated as behaviour), parameters `ml/ednet/calibration.json`, mechanisms `sim/params/mechanisms.json`.
- 20 quizzes, seeds 3001-3020. These seeds were not used in the H1 experiment (1001-1020). Each quiz has its own 20 questions, 300 students in 15 cohorts and 3 attempts per student.
- Two prevalences: 12 % of all attempts, and 1.67 % (about 5 % of final attempts).
- In every quiz 6 cohorts are the reference (120 students) and 9 are the test. The assignment is a seeded permutation. Test cohorts are never used to fit or to set a cutoff.
- Everything is synthetic. The result says nothing about real misconduct.

## Measurements

- False-positive rate on ordinary test attempts and recall on cheating test attempts, per quiz, then the mean over the 20 quizzes with a 95 % bootstrap interval over quizzes (10,000 resamples).
- Recall per cheating type. Lift: precision divided by prevalence in the test cohorts.
- Sensitivity to the size of the reference: 2, 4 and 6 cohorts (40, 80, 120 students).
- Harness check: the ten attempts of the M4 scenario are rebuilt in Python. The Go test labels its random draws with question ids created by the server, so the individual times differ from run to run and one run cannot be copied exactly. The scenario is therefore repeated 200 times. C0 has to flag both crafted attempts every time, and the four ordinary attempts of #39, named only for variance, have to be a typical outcome.

## Success criterion and decision rule

A candidate is accepted if, at both prevalences, the mean false-positive rate is at most 5 % with an upper interval bound of at most 7 %, and the lower bound of the lift is above 1.

Among accepted candidates the one with the highest mean recall at 12 % prevalence is adopted. If two are within 2 percentage points, the one with fewer moving parts wins (C0, then C1, C2, C3). If none is accepted, the rules go to shadow mode as well, and the M4 demonstration shows signals marked as not calibrated.

## Changes

- 22 December 2026, before the first run: the harness check uses 200 repetitions instead of one copy, for the reason given there.
- 22 December 2026, after the first run: the run showed that C2 and C3 are silent on many quizzes, because with a small reference more than 5 % of its own calibration attempts lie outside the range on some feature and no usable cutoff exists. Two outputs were added to describe this: the number of silent quizzes, and an exploratory table with 120 to 960 reference students on ten larger quizzes (seeds 3101-3110). The candidates, the criterion and the decision rule are unchanged, and the exploratory table does not enter the decision.
