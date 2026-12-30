# T-118 Text reuse is found by matched passages with readable spans

Owner: Yerdaulet. Phase: 5. Depends on: T-027, T-067, T-116. Size: L. YouTrack: LMS-167.

## Goal

A copied passage of 50 words or more is found wherever it stands in the text, and the teacher sees both passages. Shared templates and marked quotations raise no signal. Requirements: FR-363.

## Read

- `ml/integrity_service/engine.py` and `ml/integrity_service/store.py` (arrive with #48)
- `ml/integrity/code/algorithm.py` (arrives with #38): function `winnow`
- `ml/integrity/evaluate.py` (arrives with #36): `read_pan`, `h3_metrics`, `span_metrics`
- `documentation/ml/plan.md`, line L3
- `docs/03_architecture/events.md`, section `risk.plagiarism`

## Do

1. Add `ml/integrity/passages.py`: word n-grams, winnowing, and joining of neighbouring hits into matched runs in both texts. Winnowing with gram length `k` and window `w` finds every common run of at least `w + k - 1` tokens, so choose values where this is at most 50. The present window method (200 tokens, Jaccard) misses short copies: at threshold 0.50 two full windows with a shared passage under 135 tokens cannot pass.
2. Normalise as the present tokenizer does and keep the map to code points of the extracted text. Spans are half-open code-point offsets, also after look-alike letters or zero-width characters were normalised.
3. Repeat H3 on all of PAN-PC-11, not on subsets of 360 documents. Split by source family. Report pair precision and recall, candidate recall, plagdet, recall by passage length and by type of obfuscation, and false alerts per 100 documents, with intervals. Choose all limits on validation.
4. Replace the comparison in `engine.py`. Store fingerprints per document in an index table, keep the present inbox, retry limit and outbox. Raise the detector version, so an old and a new signal have different `risk_id` values.
5. Remove the assignment text, teacher templates and shared fragments before counting. Templates are stored per assignment and version. A fragment found in a large share of the group counts as common text. Changing a template re-indexes that assignment only.
6. Remove marked quotations with a reference. Show the removed length, so a teacher can see a work that is mostly quotation.
7. Write an evidence policy as data (rule 2 in `documentation/ml/serving.md`): minimum matched run, minimum matched share, maximum share of the class per fragment, measured false pairs per class. A signal names its policy version. Pairs are dependent, so no false-positive certificate is attached.
8. Compare parallel groups of the same assignment and earlier runs of the course. Assignments are created per group, so match them by their common template or content version. Check that the teacher of the target may open the source; otherwise show only that a match exists in another group and who can open it.
9. Look at earlier submissions of both authors first. A student who hands in again must never appear as the copier of the own text.
10. Read text from the clean extraction of T-067. A text without a usable layer, above the size limit or marked as machine-read gives `ai.assessment_state` abstained with the reason.
11. The contract defines `similarity` as a window Jaccard. Matched length has another meaning, so raise `risk.plagiarism` to version 2 with the skill `change-contract` and support both versions for 30 days.
12. Measure false pairs on honest texts: count pairs per class of 30 and of 100 students for each kind of assignment that the test data allows.

## Done when

- [ ] Property test: a verbatim copy of 50 tokens is found at every start position of a 1,000-token text (fails today).
- [ ] A copy after an introduction of 30, 50, 70 and 100 tokens is found each time.
- [ ] A class of 30 with a shared 200-word form and no other overlap gives 0 signals. The review counted 435 before.
- [ ] A1 by one author, copy B1 by another, A2 again by the first: only B1 is flagged.
- [ ] Both offsets of every span cut out exactly the shown passage, tested with Kazakh and Russian letters and emoji.
- [ ] Two parallel groups with one copied work give one signal.
- [ ] The report answers H3 by type and length and gives false alerts per 100 documents. Target from the plan: recall 0.85 for literal copies from 50 words at one false alert per 100 honest texts.
- [ ] Text of one repeated word with 64 KiB finishes within the job limit.

## Do not

- Do not add encoders, translation or paraphrase search. That is T-128.
- Do not process student text outside Kazakhstan.
- Do not call a match plagiarism on a screen or in an event text.
- Do not commit corpus files.
