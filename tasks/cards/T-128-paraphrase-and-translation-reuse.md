# T-128 Paraphrased and translated reuse is compared across encoders and verified in shadow mode

Owner: Yerdaulet. Phase: 5. Depends on: T-114, T-118. Size: L. YouTrack: LMS-177.

## Goal

The team knows whether a search by meaning finds paraphrased and translated passages that matched runs miss, at a false alert rate a teacher can bear. The result runs in shadow mode, and the report says so if matched passages alone are better. Requirements: FR-364.

## Read

- `documentation/ml/plan.md`, line L3 and hypothesis H6
- `documentation/ml/modal.md`: prices, data rules, records
- `ml/integrity/evaluate.py` (arrives with #36) and `ml/integrity_service/engine.py` (arrives with #48)
- `documentation/ml/serving.md`: evidence policy, shadow mode

## Do

1. Follow H6 in `ml/PROTOCOL.md` (added by T-113). Build test pairs in `ml/experiments/reuse_multilingual/`: Kazakh and Russian, Russian and English, Kazakh and English, plus paraphrases in each language. Lengths from 50 to 1,000 words. Split by source document, so no source is in two parts.
2. Check the data first. PAN-KK: the record on Zenodo is a small archive of code and scripts, so confirm that the pairs are inside and under which licence. KazParC: gated, a person has to accept its terms. KazakhTextDuplicates 2.0: Apache 2.0. FineWeb-2: honest texts. Every set goes through the catalogue of T-113.
3. Mark generated translations and paraphrases as synthetic, with generator and prompt version, and report them apart from pairs written by people.
4. Add hard honest pairs: two students on the same topic, texts from the same source with proper citation, standard phrases of a course report. Without them a semantic model looks better than it is.
5. Compare retrieval: BM25, four encoders (`harrier-oss-v1-0.6b`, `Qwen3-Embedding-0.6B`, `granite-embedding-311m-multilingual-r2`, `bge-m3`), rank fusion, and two rerankers (`Qwen3-Reranker-4B`, `bge-reranker-v2-m3`). Check each licence again. The card of the first encoder does not list Kazakh in its text, so test it, do not assume it.
6. Report recall@10, recall@100 and nDCG@10 by language pair and length with intervals. Ablations: each path alone, without the reranker.
7. Choose one encoder with these numbers and write a decision record with its licence, size and speed on CPU.
8. Train one verifier (`mmBERT-base`) on aligned and near-topic pairs with three seeds. It takes a candidate pair and returns spans in both texts or "no match". Freeze its threshold on validation.
9. Decide by H6: recall of at least 0.70 for translated passages from 150 words at one false alert per 100 honest texts. Compare with T-118 alone and with the union of both. A path that adds no recall at the alert limit is dropped.
10. Add the chosen path to `integrity-scorer` behind the literal path. Real student text needs a CPU model or a `kz_only` node. Without one the state is "not assessed" with the reason.
11. Register the model through T-116 with state shadow. Results go to the shadow table with evidence policy, spans and language pair. No event `risk.plagiarism` is published from it.
12. After some weeks on test courses report candidates per class. A person reads a random sample of flagged and unflagged pairs. This number decides about promotion in a later task.

Costs: the research note estimates 3.20 GPU hours and 15.52 dollars for line L3, with a cap of 8 dollars for the retrieval comparison. Replace both by the smoke run of T-114. Every paid run needs the owner's yes.

Edge cases: mixed Kazakh and Russian in one sentence, Kazakh in Latin letters, a work that translates its own earlier submission, quoted laws, a passage split across two pages, text read by OCR.

## Done when

- [ ] One generated table compares BM25, four encoders, fusion and rerankers by language pair and length (fails today, translated pairs are found by nothing).
- [ ] H6 is answered with yes or no, and the first paragraph says whether matched passages alone are better.
- [ ] False alerts per 100 honest texts are measured with an interval, with the hard honest pairs shown apart.
- [ ] Both spans of a result open the exact original text, also for a translated pair.
- [ ] A marker result in the shadow table appears in no teacher or student route.
- [ ] No source document is in two splits, checked by a test.
- [ ] Every row names a run id, and `ml/cloud/spend.csv` shows estimate and cost.

## Do not

- Do not show these candidates to teachers in this task.
- Do not send student text to Modal, also not for a quick check.
- Do not use models with a non-commercial licence for the service.
- Do not turn a high similarity of meaning into a statement about copying. Two texts on one topic are alike.
