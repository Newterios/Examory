# Results of the calibration PoC

Run on 22 December 2026 with the protocol in [PROTOCOL.md](PROTOCOL.md). Raw numbers per quiz: [results.json](results.json). All data are simulated. Values are means over 20 quizzes with 95 % bootstrap intervals over quizzes.

## Candidates, 120 reference students

| Prevalence | Candidate | FPR, % | Worst quiz, % | Recall, % | Lift | Silent quizzes |
|---|---|---|---|---|---|---|
| 12% | C0 | 25.9 [24.4, 27.7] | 38.2 | 54.5 [52.0, 56.9] | 1.87 [1.78, 1.97] | 0 of 20 |
| 12% | C1 | 26.4 [24.8, 28.2] | 38.7 | 56.0 [53.3, 58.5] | 1.89 [1.78, 1.98] | 0 of 20 |
| 12% | C2 | 1.3 [0.4, 2.5] | 7.4 | 5.9 [1.6, 10.7] | 0.81 [0.21, 1.48] | 15 of 20 |
| 12% | C3 | 2.5 [1.6, 3.4] | 6.3 | 13.4 [8.8, 18.0] | 2.30 [1.51, 3.05] | 7 of 20 |
| 1.67% | C0 | 25.6 [24.1, 27.3] | 36.2 | 53.9 [47.2, 60.7] | 2.06 [1.84, 2.29] | 0 of 20 |
| 1.67% | C1 | 26.1 [24.5, 27.8] | 36.6 | 55.8 [48.9, 62.7] | 2.09 [1.86, 2.31] | 0 of 20 |
| 1.67% | C2 | 0.7 [0.0, 1.7] | 7.0 | 1.8 [0.0, 4.7] | 0.26 [0.00, 0.66] | 18 of 20 |
| 1.67% | C3 | 2.1 [1.1, 3.3] | 6.8 | 16.3 [7.9, 25.5] | 3.03 [1.51, 4.66] | 11 of 20 |

A quiz is silent when the cutoff is above the highest possible score, so nobody can be flagged.

## Recall by cheating type, prevalence 12 %, %

| Candidate | Copying from a peer | Looking answers up | Knowing the answers beforehand | Proxy test-taker |
|---|---|---|---|---|
| C0 | 75.3 [68.8, 81.4] | 37.4 [32.5, 42.6] | 57.5 [53.3, 62.0] | 42.7 [36.1, 49.5] |
| C1 | 76.1 [70.0, 81.8] | 35.9 [30.7, 41.5] | 61.8 [58.0, 65.8] | 43.5 [37.1, 49.6] |
| C2 | 11.0 [2.9, 20.2] | 4.7 [0.9, 9.9] | 5.1 [1.3, 9.7] | 1.4 [0.0, 3.6] |
| C3 | 29.7 [18.6, 41.3] | 3.9 [1.5, 7.2] | 12.5 [7.9, 17.0] | 4.0 [1.3, 7.1] |

## Smaller references (C3)

| Prevalence | Reference students | FPR, % | Recall, % | Silent quizzes |
|---|---|---|---|---|
| 12% | 40 | 0.7 [0.0, 1.7] | 3.6 [0.0, 9.1] | 18 of 20 |
| 12% | 80 | 0.8 [0.0, 1.7] | 3.1 [0.0, 6.7] | 17 of 20 |
| 12% | 120 | 2.5 [1.6, 3.4] | 13.4 [8.8, 18.0] | 7 of 20 |
| 1.67% | 40 | 0.5 [0.0, 1.4] | 3.1 [0.0, 9.4] | 19 of 20 |
| 1.67% | 80 | 2.0 [0.5, 3.8] | 6.4 [0.6, 14.3] | 15 of 20 |
| 1.67% | 120 | 2.1 [1.1, 3.3] | 16.3 [7.9, 25.5] | 11 of 20 |

## Larger references (C3, exploratory, ten other quizzes)

Added after the first run. It does not enter the decision.

| Prevalence | Reference students | FPR, % | Recall, % | Silent quizzes |
|---|---|---|---|---|
| 12% | 120 | 1.3 [0.4, 2.3] | 11.2 [4.3, 18.6] | 5 of 10 |
| 12% | 240 | 1.9 [1.2, 2.7] | 17.0 [11.7, 22.0] | 1 of 10 |
| 12% | 480 | 3.0 [2.4, 3.6] | 21.4 [18.1, 25.1] | 0 of 10 |
| 12% | 960 | 3.0 [2.4, 3.7] | 20.9 [17.6, 24.6] | 0 of 10 |
| 1.67% | 120 | 2.8 [0.6, 5.3] | 18.2 [3.9, 33.2] | 6 of 10 |
| 1.67% | 240 | 4.4 [3.2, 5.5] | 36.2 [27.9, 45.6] | 0 of 10 |
| 1.67% | 480 | 4.5 [3.8, 5.4] | 33.1 [25.1, 41.4] | 0 of 10 |
| 1.67% | 960 | 4.2 [3.4, 5.0] | 33.5 [26.9, 41.1] | 0 of 10 |

## Harness check on the M4 scenario, 200 repetitions

C0 flags both crafted attempts in 200 of 200 repetitions and 4.2 of the eight ordinary attempts on average. Variance of answer times is named in 831 of the alerts on ordinary attempts, rarity of shared answers in 28. The result of #39, four of eight and all on variance, is therefore a typical outcome.
C1 flags both crafted attempts in 200 of 200 repetitions and 0.14 ordinary attempts on average.

The scenario draws ordinary answer times from a flat range of 14 to 36 seconds. Real answer times spread more, so a low variance is a property of the scenario itself. C1 looks repaired on this scenario and still has a false-positive rate of about 26 % on the simulated quizzes. Passing the M4 scenario says nothing about calibration.

## Decision

C3 is the only candidate that meets the criterion, and it is adopted. Three conditions go with it.

1. The scorer publishes nothing for a quiz until its reference holds 240 students. At 120 students C3 is silent on 7 and 11 of 20 quizzes. At 240 it was silent on one quiz of twenty.
2. The teacher sees the size of the reference beside every signal. A quiz below the limit is shown as "not enough data", which is one of the states FR-28 asks for.
3. For the M4 demonstration the reference of the demo quiz is filled with simulated attempts through the replay of LMS-55 and labelled as simulated.

The price is recall. C3 finds 13.4 % of the simulated cheating attempts at 12 % prevalence, against 54.5 % for C0. C0 reaches its figure by flagging a quarter of all ordinary attempts.

## Limits

- Simulated students and assumed cheating mechanisms. Nothing here is a detection rate for real students.
- Reference and test attempts come from one simulated population. A real second cohort may behave differently from the first.
- A quiz with 240 earlier students is large for one course at AITU. Smaller quizzes stay without signals until a method that needs less data is tested.
- The cutoff rule is not implemented in `ml/service` yet. This PoC only selects it.

## Reproduce

About 30 seconds on a laptop. Needs Go 1.23 or newer and Python 3.12.

```bash
python3.12 -m venv .venv && .venv/bin/pip install -r ml/service/requirements.txt
(cd sim && go build -o ../examory-sim ./cmd/examory-sim)
.venv/bin/python -m unittest ml.experiments.calibration_poc.tests.test_calibration -v
.venv/bin/python -m ml.experiments.calibration_poc.run --sim-binary ./examory-sim
git diff --stat ml/experiments/calibration_poc/results.json   # empty if the numbers match
```
