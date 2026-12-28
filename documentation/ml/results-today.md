# ML results so far

Read this when you need a measured number, want to quote one in the thesis, or plan an experiment that builds on an earlier one.

State on 28 December 2026. Almost all behaviour results come from simulated students. They say how a detector acts in the simulator and are not detection rates for real cheating. The simulator is `sim/` on main. "SIM-BL" is the world where cheating is simulated as behaviour; response times are calibrated on EdNet.

Terms: FPR is the share of honest attempts that get flagged. Recall is the share of cheating attempts that get flagged. Brackets are 95 % intervals. pp means percentage points.

## Hypotheses

| | Question | Success criterion | State | Source |
|---|---|---|---|---|
| H1 | Does a multivariate detector with peer features beat simple rules? | at least 15 pp more recall at FPR up to 5 %; below 5 pp the rules are adopted | Not met. Rules adopted. Test on real quiz logs is open | main, `docs/08_verification/verification_plan.md` |
| H2 | Do explanations and evidence save review time? | median review time down 30 %; agreement with an interval; at least 2 teachers, 20 cases each | Not started, needs the pilot | main, same file |
| H3 | Does windowed MinHash find literal and lightly edited reuse? | pair precision 0.90, pair recall 0.85, candidate recall 0.95 | Missed on all splits | pull request #36 |

H1 has a condition. The rules win when known cheating attempts are removed from the training data. If the 12 % of cheating attempts stay in, the forest finds 21.4 pp [15.6, 26.6] more peer copying than the rules. At 5 % prevalence of final attempts the rules stay ahead in both cases (`protocol.md`, `protocol_prevalence.md` in the tables folder).

## Behaviour detectors, on main

Files: `ml/experiments/inflation/results/tables/`. Protocol: 20 seeds (1001 to 1020), 2,000 students, 3 attempts, 20 questions, 12 % cheating, split by cohort, threshold frozen on validation at a nominal FPR of 5 %.

| Detector on SIM-BL | Recall, % | FPR, % | Peer copying, % | Proxy test-taker, % |
|---|---|---|---|---|
| Quantile rules | 36.2 [33.0, 39.3] | 5.2 [4.5, 5.8] | 65.5 [60.1, 70.9] | 10.7 [7.3, 14.2] |
| Isolation Forest with peer features | 27.8 [25.8, 29.7] | 5.0 [4.4, 5.6] | 61.0 [56.5, 65.4] | 9.5 [7.8, 11.3] |
| Isolation Forest without them | 22.9 [21.0, 24.9] | 5.3 [4.7, 6.0] | 21.5 [18.7, 24.3] | 8.3 [5.8, 11.1] |

Two more findings of the article (`docs/11_paper/manuscript.md`, frozen):

- Recall depends on how cheating is simulated. It falls from 46 to 62 % with injected anomalies to 23 to 36 % with simulated behaviour. A gradient-boosting classifier trained on injected labels falls from 79.8 % to 45.1 % (`supervised.md`).
- A threshold does not travel. Detectors without peer features, fitted on synthetic data at a nominal 5 %, flag 11 to 39 % of real EdNet attempts. EdNet has no cheating labels, so the share is read as FPR under an assumption (`ednet.md`).

## Calibration study, decision C3

Files: `ml/experiments/calibration_poc/` on branch `LMS-49-rule-calibration-poc`, no pull request yet. Protocol written before the run. 20 simulated quizzes the detector has not seen, seeds 3001 to 3020, 120 reference students with 3 attempts each. A quiz is silent when its cutoff is above the highest possible score, so nobody can be flagged.

| Rule | Reference | Tails | FPR, % at 12 % cheating | Recall, % | Silent quizzes | FPR, % at 1.67 % cheating |
|---|---|---|---|---|---|---|
| C0, as in #39 | synthetic generator | both | 25.9 [24.4, 27.7] | 54.5 [52.0, 56.9] | 0 of 20 | 25.6 [24.1, 27.3] |
| C1 | synthetic generator | suspicious only | 26.4 [24.8, 28.2] | 56.0 [53.3, 58.5] | 0 of 20 | 26.1 [24.5, 27.8] |
| C2 | own quiz | both | 1.3 [0.4, 2.5] | 5.9 [1.6, 10.7] | 15 of 20 | 0.7 [0.0, 1.7] |
| C3, adopted | own quiz | suspicious only | 2.5 [1.6, 3.4] | 13.4 [8.8, 18.0] | 7 of 20 | 2.1 [1.1, 3.3] |

C3 is the only one that meets the criterion. Its conditions: no signal before the reference holds 240 students, the reference size stands beside every signal, a demo reference is labelled as simulated.

What to say with it:

- The 2.5 % mean counts silent quizzes as 0 %. On quizzes that can flag, it is 3.9 % at 12 % cheating and 4.8 % at 1.67 % (review check).
- "240 students" was measured with 3 attempts each, 720 attempts. With one attempt per student, 240 students were silent in 6 of 10 quizzes, 720 in none (review check).
- C3 finds 29.7 % of peer copying, 12.5 % of prior knowledge of answers, 4.0 % of proxy test-takers and 3.9 % of look-ups.
- C3 is not implemented in `ml/service`. No detector in an open pull request holds 5 % on an unseen quiz, so the M4 demo must label its signals as not calibrated.

## Follow-up studies in open pull requests

| Pull request, file | Protocol | Result | Limits |
|---|---|---|---|
| #47, `ml/experiments/behavior/results.md` | one world, seed 42, 645 honest test attempts | FPR: forest 6.05 %, rules 4.34 %. Fast and strong students: forest 9 of 72 (12.5 %), rules 3 of 72 | One seed, no intervals. The text says slow students are hit most by the rules; 20 seeds show fast and strong first: 7.7 % against 5.9 % (review check) |
| #51, same file | same world, 24 cases of prior knowledge, 165 honest final attempts | Gain rule finds 11 of 24 with 6 of 165 false alarms. Forest and rules find 3 of 24 | One seed. Over 20 seeds: 57.1 % against 32.2 % for the rules, 4.1 % false alarms (review check). Needs earlier attempts on the same quiz |
| #52, `ml/experiments/behavior/live_results.md` | 60 complete attempts, old and new reader | Score difference 0 | Partial attempts were not measured there. Students stopped by the same deadline are wrongly treated as synchronised; fix before merge |
| #53, same file | one quiz, 500 earlier attempts, 76 honest later ones | False alarms: forest 4 to 1, rules 14 to 4 | Model trained on the same simulated quiz. On 20 unseen quizzes 16.4 % (forest) and 14.5 % (rules) (review check) |
| #39, draft | the M4 scenario, 2 crafted and 8 ordinary attempts | Rules flag both crafted and 4 ordinary attempts | A scenario test proves nothing about calibration |

## The service under load

Pull request #41, `ml/service/benchmarks.md`. One scorer on a laptop (Ryzen 5 7535HS, WSL2), 18,000 events in 900 s, one course and one quiz.

| Measure | Value |
|---|---|
| Offline and service scores, 16 attempts | equal, difference 0 |
| Submitted attempts scored | 600 of 600, no HTTP failure |
| Submission to acknowledged signal, 159 signals | p50 2.70 s, p95 5.84 s, p99 8.58 s |
| Scorer CPU and memory, mean | 13.7 % of one logical core, 127 MiB |

The replay ran about 5.3 times faster than event time, so the wait for peers was shorter than in life. The reviewer expects about 4 s more at the median (estimate). The parity world had no pair submitting within 5 s, so peer features were not checked live. NFR-3 (10 s at p95) is therefore not proven.

## Text, code, AI text, video

| Pull request, file | Data and protocol | Result | Limits |
|---|---|---|---|
| #36, `ml/integrity/results.md` | PAN-PC-11, five splits of 360 documents, seeds 42 to 46 | Candidate recall 1/4, 0/4, 1/3, 0/2, 0/1. Pair recall 0. Precision undefined | 1 to 4 qualifying pairs per split. See below |
| #38, `ml/integrity/code/results.md` | BigCloneBench sample, 256 test pairs, cutoff 0.20 chosen on validation | Precision 0.979 [0.937, 1.000], recall 0.990 [0.962, 1.000], FPR 4 of 64, 6.25 % [0.0, 35.3] | Given pairs only, no search. 100 students make 4,950 pairs, so this FPR would mean about 309 false pairs |
| #44, `ml/integrity/ai_text/results.md` | HC3 English, 10,423 human and 5,168 generated test answers | Trigram model: recall 81.2 %, FPR 4.9 %. Style model: 70.7 %, 4.9 % | On 91 human TOEFL essays the trigram model flags 41 (45.1 %), the style model 1. Topic and length differ too. No Russian, no Kazakh |
| #45, draft, `ml/proctoring/README.md` | none | Accuracy not measured | Needs clips recorded with consent |

Why H3 failed. The exhaustive comparison also has pair recall 0, so the search step is not the only problem. Two 200-token windows share enough shingles for the lowest tested threshold (0.50) only when the copied passage has at least 135 tokens, while H3 counts passages from 50. Alignment of the windows also matters. The reported setting of 0.80 and 50 tokens is what the tie-break returns when nothing is found on validation. It is not a validated threshold, although #48 uses it.

## Not measured yet

- Any detector on real quiz logs. The converter in #46 needs fixes, because its output is refused by the frozen reader.
- Review time and agreement of teachers (H2), and FPR by language or for students with extra time.
- Text reuse and AI text in Kazakh and Russian.

## Rules for quoting a number

1. Name the file, the protocol, the interval and the word "simulated" where it applies.
2. "Review check" marks a number the reviewer computed on 28 December 2026. Its scripts are not in the repository. Repeat it in a committed study before it enters the thesis.
3. `docs/11_paper/`, `ml/anomaly/` and `ml/experiments/inflation/results/` are frozen. New work wraps them.

What comes next is in [plan.md](plan.md). How a detector goes live is in [serving.md](serving.md). The state of each pull request is in [pull-requests.md](../state/pull-requests.md).
