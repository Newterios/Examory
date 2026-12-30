# ML research plan

Read this when you choose, start or review an ML experiment. It says what each research line asks, on which data, and which result decides it.

Everything here is planned. Results that exist are in [results-today.md](results-today.md). Prices and compute rules are in [modal.md](modal.md). Costs below are estimates from the prices of 28 December 2026; the first smoke test of each job replaces them. Decision rules become binding when `ml/PROTOCOL.md` is merged, before the first run.

## Main claim

A detector states its false-positive rate, holds it on a quiz it has not seen, and says "not enough data" when it cannot.

FPR (false-positive rate) is the share of honest attempts that get flagged, recall the share of cheating attempts that get flagged, pp means percentage points. The adopted rule C3 holds the FPR at 2.5 % but finds only 13.4 % of simulated cheating and needs about 240 earlier students per quiz, which is large for one course at the university. The gap is in calibration and in small groups. So L1 and L2 form the main study, and the other lines support it.

| Hypothesis | Line | Primary metric | Holds when |
|---|---|---|---|
| H4: a rule keeps its stated FPR on unseen quizzes, including small courses | L2 | FPR on 20 held-out simulated quizzes, 60 students of the target quiz in the reference | mean at most 5 %, worst quiz at most 7 %, at most 10 % of quizzes silent |
| H5: a sequence model finds more than C3 and the gain rule at the same FPR | L1 | recall difference, 20 seeds | at least 10 pp and the interval lies above 0 |
| H6: two-path text reuse works where windows failed | L3 | recall at 1 false alert per 100 honest texts | 0.85 for literal copies from 50 tokens, 0.70 for translated passages from 150 words |
| H7: proposed points are as close to a teacher as a second teacher is | L6 | quadratic weighted kappa (QWK) on works not deferred | within 0.05 of teacher against teacher |

A failed hypothesis is written up in the same place. L1 to L4 and L6 are the results the thesis may claim. The other lines are built behind the same interfaces and claim nothing until their labels exist (see "People's time").

## Order

```mermaid
flowchart LR
  P[Protocol and dataset catalogue] --> M[Launcher and run records]
  M --> C[L2 certified calibration]
  C --> S[L1 behaviour model]
  M --> T[L3 text, L4 code]
  M --> G[L6 grading assistant]
  T --> U[L8 tutor, later]
```

## The lines

Lines L1 to L4, L6 and L7 belong to the diploma. L5, L8, L9 and L10 are later: their cards come out of T-152, and from L5 only the comparison of two models in #44 (T-005) belongs to phase 0. A part marked "later" inside another line is later too. "KZ only" means data that stays on own hardware in Kazakhstan.

### L1 Behaviour sequence model

- Question: does the order and timing of actions show more than separate features?
- Data: EdNet KT2 (CC BY-NC 4.0) for training, the first level with answer changes: 56.4 million log rows of 297,444 students. Our simulator for labelled tests. Response times with 94 flagged examinees (`emip-mglnrt`) test only the time part, and only if the author agrees, since no licence was found.
- Model: causal transformer with 2, 8 and 30 million parameters that predicts the next action, answer and time. The score is surprise, adjusted for the speed of the student. Items enter by type, length, position and time limit, because EdNet question ids mean nothing here; item effects are estimated from the present cohort after the quiz closes. Never trained on injected labels.
- Baselines: C3, Isolation Forest, gain rule, lognormal response-time model. Ablations: no time, no revisions, no item adjustment, no pre-training, questions nobody answered before.
- Decision: H5. If it fails, C3 plus the gain rule stay. A second version is trained without EdNet, so that a later product is not tied to a non-commercial licence, and the gap is reported.
- Compute: 4.03 H100 hours, 19.09 dollars, cap 24. The estimate counted 131.4 million events, more than KT2 has, and an ideal GPU speed that data loading for small models will hardly reach. Later: 100 million parameters, 4.38 hours, 20.75 dollars.

### L2 Certified decision rule

- Question: can the FPR be promised before the quiz, and with how few students?
- Data: 20 simulator seeds, then consented quizzes of the university (KZ only).
- Method: conformal calibration. The target FPR is fixed first, the threshold is one order statistic with an exact binomial bound, one attempt per student, and an explicit abstain state. For small courses earlier quizzes are pooled. The unit is then the quiz, because one quiz shifts all its scores together, so hierarchical conformal methods are used ([arXiv 2306.06342](https://arxiv.org/abs/2306.06342)).
- Baselines: C0 to C3. Ablations: own quiz against pool; 30 to 960 students; 0, 1.67, 5 and 12 % cheating in the reference; whole groups held out.
- Decision: H4, with the FPR of every left-out quiz and the share above 5 %. Highest FPR in a student group at most 1.5 times the overall one (target).
- Sizes at 95 % confidence (own calculation, exact binomial bound): FPR 5 % needs at least 59 honest attempts, FPR 1 % at least 299. With 240 attempts the threshold for 5 % gives an expected FPR of 2.9 %. The library `nonconform` certifies all thresholds at once and needs about 593 for 5 %, so it serves as a cross-check.
- Compute: CPU.

### L3 Multilingual text reuse

- Question: can copies, paraphrases and translations between Kazakh, Russian and English be found with evidence a teacher can read?
- Data: PAN-PC-11 (free research use), PAN-KK (CC BY 4.0 on the record; check that the pairs are inside), KazakhTextDuplicates 2.0 (Apache 2.0), KazParC (accept its terms first), FineWeb-2 as honest text (ODC-BY).
- Model: path one, winnowing fingerprints with the length of the matched run. Path two, BM25 and dense vectors with rank fusion, a reranker and a span verifier. Four encoders are compared.
- Baselines: present MinHash, BM25, TF-IDF. Metrics: recall@10 and @100, nDCG@10, plagdet, false alerts per 100 honest texts.
- Decision: H6. A path that adds no recall at the alert limit is dropped.
- Compute: 3.20 GPU hours, 15.52 dollars.

### L4 Code similarity

- Question: which method stays usable for a whole course?
- Data: ConPlag (CC BY 4.0), IR-Plag (Apache 2.0), Project CodeNet as honest solutions of one task after its data licence is confirmed.
- Model and baselines: own fingerprints on tree-sitter tokens, code embeddings as a second signal; JPlag 6.3.0 (GPL-3.0, separate process) and Dolos (MIT) as references.
- Metric and decision: at most 5 false pairs per assignment with 100 students, about 0.1 % of 4,950 pairs. Embeddings are kept only if they add recall at that limit. FPR is shown by program length.
- Compute: 2.11 A100 hours, 6.62 dollars.

### L5 AI-text indicators and process evidence (later, see T-152)

- Question: is any AI-text detector fair enough to show, by language? The expected answer is no.
- Data: AINA-KK for Kazakh (non-commercial), LLMTrace for Russian and English (Apache 2.0), RAID (MIT), human TOEFL essays as a bias test, consented texts of the university last (KZ only).
- Model: two fine-tuned encoders and Binoculars. Baselines: the two models of #44.
- Metric and decision: recall at 1 % FPR per language and length, after paraphrase. Off by default in every case. Showing a note needs an accepted FPR for second-language writers and a decision of the supervisor.
- Process evidence: blocks of typed, deleted and pasted text with times rounded to a second, shown to student and teacher. No key timing and no identification by typing.
- Compute: 2.37 L40S hours, 5.76 dollars, cap 8.

### L6 Grading assistant

- Question: can a model propose points per criterion with a real quote, and know when to stop?
- Data: SciEntsBank and Beetle (CC BY 4.0) for the method; about 200 works marked by two teachers for the real test (target, KZ only).
- Model: three open models (Qwen4-35B-A3B, Qwen3.8-27B, a Kazakh fine-tune), prompted, then one LoRA. Baselines: TF-IDF with ridge regression, teacher against teacher.
- Decision: H7, 99 % of quotes exist in the work, and the injection suite passes (see [serving.md](serving.md)). Otherwise the feature stays off.
- Compute: 1.93 GPU hours, 10.05 dollars.

### L7 Item calibration

- Question: which questions are weak or leaked, and how many students are needed to know?
- Data: simulator, EdNet, own quizzes (KZ only). XES3G5M for knowledge tracing.
- Model: two-parameter item model and lognormal times with course priors, a drift chart per item. Baselines: percent correct, Elo.
- Decision: parameters are recovered at 60, 120 and 240 students with stated error, and a simulated leak is found with a stated delay. Below that size the page shows "not enough data".
- Compute: CPU. Knowledge tracing is later, under 2 L40S hours.

### L8 Course tutor (later, see T-152)

- Question: can answers come only from approved course files, with a page reference?
- Data: RAGBench_Kazakh (CC BY 4.0, machine-translated), 200 own questions checked by teachers.
- Model: retrieval of L3, reranker, open language model, groundedness check. Baselines: search alone, the model without retrieval.
- Decision: recall@5 at least 0.90, supported claims at least 0.95, refusal in 100 % of the exam-lock tests. A learning trial is later and needs ethics approval; in one published trial with 2,379 students access to a tutor lowered final grades by 0.37 SD ([source](https://doi.org/10.26300/y3f8-vh05)).
- Compute: 1.00 H100 hour, 4.74 dollars.

### L9 Reading scans and handwriting, L10 Speech (later, see T-152)

- L9: five open models against Tesseract on OCRBench-Kazakh (Apache 2.0) and school notebooks (MIT). Metrics: character and word error by script, and the share of student mistakes the model silently repairs. The best model is used only for search and only after the student confirms the text. 0.50 H100 hours, 2.37 dollars.
- L10: GigaAM-Multilingual-v2 (MIT) against Whisper large-v3 on FLEURS (CC BY 4.0) and Kazakh code-switching speech (CC BY 4.0). Metric: word error by language and for mixed speech. Recordings of our own rehearsals need consent and stay in Kazakhstan. No score for speech, confidence or emotion. 0.50 L40S hours, 1.22 dollars. Question cards for a defence are later.

## Cost

First wave with all lines: 15.6 GPU hours, 65 dollars, 82 with a 25 % reserve. The diploma lines L1, L3, L4 and L6 are 11.3 hours and 51 dollars of it (sum of the lines above). The whole programme with the larger models is about 202 dollars, 303 with a 50 % reserve (estimate of the research note, not itemised there).

## People's time

Labels made by people limit the plan more than GPU hours do. Numbers are targets.

| Line | Needed from people |
|---|---|
| L6 | about 200 works marked by two teachers; 20 % of later works marked blind first |
| L8 (later) | 200 questions with checked answers |
| L5, L10 (later) | consented texts in three languages; consented recordings |
| L1, L2 | an export of quiz logs with an agreement; two teachers who agree on what "confirmed" means |

## What a reviewer will ask

| Question | Answer |
|---|---|
| Is the certificate valid on real data? | It assumes clean, independent honest attempts from the same population. Pooled quizzes, groups and hidden cheating break that. So the evidence is the measured FPR on left-out quizzes and groups. A guarantee per new quiz would need dozens of earlier quizzes |
| What if cheating attempts are in the reference? | Tested at up to 12 %. Published work reports a conservative FPR and lost recall ([arXiv 2502.04807](https://arxiv.org/abs/2502.04807)) |
| How likely is a marked attempt honest? | For C3, from its measured pairs: about 58 of 100 at 12 % cheating and 88 of 100 at 1.67 % (own calculation, simulated). This is why a signal only asks for a look |
| What does 5 % mean over a whole degree? | With independent errors an honest student with 40 quizzes gets at least one false mark with 87 % probability. The study reports how often the same honest student is marked again, without names |
| Can a student who knows the method avoid it? | Partly. The simulator gets an adversary who paces answers, and its recall is reported. Question pools and defences cover what logs cannot |
| Is it only a speed detector? | The ablation without time and the group of fast and strong students stand in the main table |
| Does EdNet leak into the test? | The simulator is calibrated on one half of the EdNet users. Rule for L1: pre-train on that half only and keep the other half for evaluation |
| EdNet comes from a practice app. What does it say about exams? | It gives general timing patterns. The non-commercial licence stays with the weights |
| Why is everything simulated? | No open labelled set of this kind was found. Real logs need an agreement with the School; a mock exam with volunteers is an idea |
| Why did H3 fail? | The windows cannot match short passages, see [results-today.md](results-today.md) |
| Who answers for a grade? | The teacher. Models have no way to write one, see [serving.md](serving.md) |
