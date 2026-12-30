---
paths:
  - "ml/**/*.py"
  - "ml/**/requirements*.txt"
---

# Python and ML

- `ml/anomaly/` and `ml/experiments/inflation/results/` are frozen. New ideas go to new modules next to them.
- Thresholds are chosen on validation and frozen before the test set is opened. Splits are by student or cohort, never by row. Intervals are cohort-level bootstrap.
- A results file is written by its script with the commit, seed and data version. Never edit a number by hand. Negative results stay in.
- Synthetic, simulated, open and real data are named as such in every table.
- Corpora, weights, videos and student texts never enter git or a public hub. Pushing a model or a dataset needs the user's yes and a private repository.
- A detector publishes a signal with explanation and evidence or abstains. It never publishes a verdict.
- Service code follows `ml/service`: idempotent intake, own database, outbox, schema validation, pinned artifact hash.
- GPU work runs through `documentation/ml/modal.md`: estimate the cost first, set a timeout, save checkpoints, write the spend down.
- Checks: `python -m unittest discover -s ml/tests`, the tests of the touched service, `ruff check ml`.
