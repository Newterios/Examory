# T-005 #38 and #44: code winnowing and AI-text studies are merged

Owner: Yerdaulet. Phase: 0. Depends on: T-002. Size: S. YouTrack: LMS-59 (related: LMS-41).

## Goal

Two finished offline studies are in `main`. Their result pages show how uncertain the small samples are, and say that neither detector is deployed.

## Read

- `ml/integrity/code/results.md` and `ml/integrity/code/evaluate.py` (branch `E-03-code-similarity`, #38)
- `ml/integrity/ai_text/results.md` and `ml/integrity/ai_text/evaluate.py` (branch `E-18-ai-text`, #44)
- `documentation/ml/results-today.md`
- `docs/03_architecture/events.md` section 4

## Do

Both branches target `main` and have no conflict. First bring `origin/main` into each branch (`git merge origin/main`): the board, the rules, `scripts/ai/` and the git hooks come from there. The review found no defect that blocks a merge. Both result pages are written by a script, so a sentence that exists only in `results.md` disappears at the next run: change the script and the page together.

1. #44, function `false_positives()` in `ml/integrity/ai_text/evaluate.py`. It resamples groups. For the 91 TOEFL essays, where every essay is its own group, one false alarm gives 0.0 % to 3.3 %, which is too narrow. Use the exact binomial (Clopper-Pearson) interval when each group has one row; `scipy` is already in `ml/requirements.txt`. Keep the bootstrap over prompts for HC3, because several answers share a prompt.
2. Correct the TOEFL column in `ml/integrity/ai_text/results.md` from the published counts: stylometry 1/91 (1.1 %, 0.0 % to 6.0 %), perplexity 41/91 (45.1 %, 34.6 % to 55.8 %). Compute the values with the function, do not type them from this card. State the method for each interval.
3. Add to that page and to the text in `evaluate()`: a false-positive rate below 5 % for language learners cannot be claimed from this sample; decision: not deployed, no `risk.ai_generated` event is produced. Explain that "perplexity" is a character trigram model trained on ChatGPT answers and no neural language model.
4. Add as an open question, marked as not checked: spacing around punctuation in HC3 may explain a part of the 45.1 %.
5. Add `ml/tests/test_ai_text.py`: 1 of 91 single groups gives an upper bound of 6.0 %; 0 of n and n of n stay inside 0 to 100 %; grouped data still uses the bootstrap; `threshold()` keeps the false positives within the budget on a small example with ties. #44 has no tests today.
6. #38, function `markdown()` in `ml/integrity/code/evaluate.py` and the page `ml/integrity/code/results.md`. Add: the cutoff 0.20 maximises F1 on a sample where 75 % of the pairs are clones. At the measured rate of 4 false alarms in 64 non-clone pairs (6.25 %), 100 students give 4,950 pairs and about 309 expected false pairs for one assignment. This is a calculation and no measurement on students. Decision: not deployed.
7. In `ml/integrity/code/README.md` warn next to "Generate a review event" that `to_risk_event.py` has no minimum evidence length, so very short methods can match by one shared fingerprint, and that the lexer stops with an error on an unterminated comment or string. T-119 fixes both before any service uses it.
8. The corpora are not in the repository, and the benchmarks were not run again in the review. If you do not run them either, write that the counts are those of the original run and only the intervals and explanations changed.
9. Get one review for each. After the user's yes merge #38, then #44, with merge commits. Update `documentation/ml/results-today.md`, `documentation/state/pull-requests.md` and `tasks/merge-order.txt`.

## Done when

- `gh pr view 38 --json state` and `gh pr view 44 --json state` show `MERGED`. Both are open today.
- `python -m unittest ml.tests.test_ai_text -v` passes; the test for 1 of 91 fails with the present function, which gives 3.3 %.
- `python -m unittest discover -s ml/tests` and `ruff check ml` pass in CI for both branches.
- `ml/integrity/ai_text/results.md` contains 6.0 % for 1/91 and the decision line; `ml/integrity/code/results.md` contains 309, 4,950 and the decision line.
- A test or a manual run shows that `markdown()` prints the new sentences, so a new run keeps them.

## Do not

- Do not change thresholds, splits or models, and do not tune on the test part.
- Do not commit corpora, essays or generated artifacts.
- Do not connect either detector to Kafka, Compose or a service.
- Do not write that 1 of 91 proves a low error rate.
