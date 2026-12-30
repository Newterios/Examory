# T-027 #36 and #37: the text reuse study and the ML chapter tell the real reason for zero recall

Owner: Yerdaulet. Phase: 0. Depends on: T-002. Size: M. YouTrack: LMS-76 (related: LMS-41).

## Goal

The PAN report shows how its threshold was chosen and explains what the window method cannot find. A test proves the explanation, and the tables can be rebuilt from committed files. Chapter 2 of the thesis uses the corrected statements.

## Read

- `ml/integrity/evaluate.py` (functions `tune` and `evaluate`)
- `ml/integrity/results.md`, `ml/integrity/README.md`
- `docs/08_verification/verification_plan.md` (section 0)
- `docs/12_thesis/chapter2_ml_methods.md` (branch of #37)
- `ml/experiments/inflation/results/tables/protocol.md`

## Do

In both branches first bring `origin/main` in (`git merge origin/main`): the board, the rules, `scripts/ai/` and the git hooks come from there.

#36, branch `E-01-pan-evaluation`, base `main`:

1. `tune` returns the highest threshold and span when rows tie, so a grid where nothing was found gives 0.80 and 50 tokens. All eight runs report exactly this corner as "validation-selected".
   - When no row has a true positive, or all rows are equal, return "no operating point". The test table then shows NA with this reason.
   - Print the validation grid of every run in `results.md`: threshold, span, precision, recall, F1.
   - State that 0.80 and 50 is no validated setting and must not be used as a threshold. #48 took it over; T-013 chooses its own.
2. Paragraph "Where the method fails" in the interpretation, the same facts in short form in the H3 status of the verification plan:
   - for two full windows of 200 tokens and shingles of 5, a literal passage of L tokens gives a Jaccard value of at most (L - 4) / (396 - L). It reaches the lowest grid value 0.50 at L = 135. H3 counts passages from 50 tokens;
   - exception: short windows at the end of a text are kept, so a whole short document copied word for word is found;
   - windows start every 100 tokens, so the result depends on the shift of the copy;
   - do not call this the only reason. The five larger test splits hold one literal pair, the others are light edits, which also break shingles, and passage lengths were not published. Count the length of the qualifying passages and add the numbers;
   - give the share of annotated pairs inside the three excluded families. The report names only the number of families.
3. Script `ml/integrity/shift_study.py` with a fixed seed: verbatim copies of 50, 75, 100, 134, 150, 300 and 1,000 tokens at random positions, exhaustive search, settings 0.80/50, 0.65/20 and 0.50/20. A check with 60 trials found 0 of 60 up to 134 tokens at 0.50/20, all copies of 300 and 1,000 tokens at 0.50/20, and 53 and 60 % of them at 0.80/50. Use the numbers of the script in the text.
4. Tests in `ml/tests/test_integrity.py`:
   - a verbatim passage of 100 tokens inside longer texts is not found at 0.50/20 by exhaustive search;
   - a copy of 1,000 tokens after an own introduction of 50 tokens is missed at 0.80/50 and found at 0.50/20;
   - a validation grid with only zeros gives "no operating point".
5. Rebuildable tables: commit one small JSON summary per run (`ml/integrity/results/<run>.json`, only counts and settings, no text of the corpus) and `ml/integrity/build_report.py`, which writes the tables of `results.md`. Take the summaries from the author's folder `ml/integrity/artifacts/`. If they are lost or lack the grid, repeat the eight runs with the commands of the report. The corpus is 1.7 GB and needs 7-Zip.
6. The three source digests fit only a checkout with Windows line endings. Hash the text with line feeds and correct them.
7. The quick-start command of the README overwrites the committed report. Give it `--output` and `--artifacts`.
8. Say next to the timing table that the speed-up was measured at 0 to 33 % candidate recall.

#37, branch `E-02-thesis-ml`, after #36:

9. EdNet sentence: "roughly 11 to 39 %" holds for detectors without peer features. Add this, and the 5.3 % of the calibrated forest with peers with the reason why it says little: EdNet has no synchronous peers.
10. H1: with 12 % cheating attempts left in the training data the result reverses, the forest gains +21.4 points [15.6, 26.6] on peer copying. At a prevalence of 5 % the rules stay ahead. State the condition under which the rules are adopted.
11. H3: replace "validation-selected" and add one paragraph with the 135-token limit and the shift effect, linked to the report.
12. Add `docs/12_thesis/` to the map in the root `README.md`.

## Done when

- The three new tests pass. On the branch today `tune` returns 0.80 and 50 for an empty grid, so the third one fails.
- `python -m ml.integrity.build_report --check` rebuilds the tables on Linux or macOS and finds no difference.
- `sha256sum` of the three sources equals the table.
- `git grep -n "validation-selected" -- ml/integrity docs/12_thesis` finds no sentence that names 0.80 and 50.
- Every number in chapter 2 has a link to a file in `main`.
- Both are merged after the owner's yes, #36 first.

## Do not

- Do not change the verdict: H3 missed its targets. Do not change the detector, T-118 does.
- Do not edit `docs/11_paper/`, `ml/anomaly/` or `ml/experiments/inflation/results/`.
- No corpus text in git. No new hypothesis after the results are known; additions are marked as exploratory.
