---
name: run-gpu-training
description: Plan, start, resume or evaluate a training or GPU job for Examory on Modal or on H200 cards, choose a model or a dataset, or compare detectors. Covers cost, checkpoints, data rules and honest evaluation.
---

# Run a GPU job

Model quality comes first here: choose the model the question needs, and use the budget fully but knowingly.

1. **Question.** Which line of `documentation/ml/plan.md` does the run answer, with which baseline, metric and decision rule? Fix them before the run.
2. **Data.** Public or synthetic data only on Modal and on any hub. Real student data never leaves the own hardware. Check the licence in the dataset catalogue. Splits by student or cohort.
3. **Dry run.** Overfit one batch, then run about 1 % on a small card. Look at the loss, the speed and a few predictions.
4. **Cost.** Estimate hours × price (`documentation/ml/modal.md` has prices with a date) show the user the command, card, timeout and the highest possible cost, and wait for a yes before every paid run, also a cheap one. The workspace budget must be set, because GPU use needs a payment card.
5. **Launch** with a timeout, checkpoints to a volume, automatic resume and a fixed seed. GPU containers can be taken away at any moment.
6. **Evaluate** on data that was not used for any choice. Report intervals by cohort, results per language and group, and the false-positive rate at the frozen threshold. A negative result is written down like a positive one.
7. **Record.** Run file with commit, data version, seed, hours and cost; a line in the spend log; the model card. Weights stay out of git and out of public hubs.

| Need | Open |
|---|---|
| Modal functions, volumes, GPUs | `.agents/library/ml/modal/SKILL.md` |
| fine-tuning a language model | `.agents/library/ml/trl-training/SKILL.md` |
| embeddings in PostgreSQL | `.agents/library/ml/pgvector-semantic-search/SKILL.md` |
