# T-152 Later: tutor with sources, speech, OCR benchmark and further ML studies

Owner: Yerdaulet. Phase: 7. Depends on: T-126, T-128. Size: L. YouTrack: LMS-199.

## Goal

The ML work after the diploma is split into cards that one session each can finish. This card trains and builds nothing: its result is the child cards, their order and a list of the human labels each one needs. Requirements: FR-366, FR-378, FR-379.

## Read

- `documentation/ml/plan.md` (lines L5 and L7 to L10) and `documentation/ml/serving.md` (course tutor)
- `documentation/ml/modal.md` (launcher, prices, data classes)
- `documentation/security/privacy.md`
- `documentation/product/live-coding.md` (similarity and recording)
- `documentation/architecture/decisions/ADR-019-ml-calibrated.md`
- `tasks/TEMPLATE.md`

## Do

1. Make a table first: part, labels needed, hours, who gives them. The limit is the time of teachers, and one group of teachers cannot serve all parts at once. The owner picks the order. A part without its labels stays `later` and claims no result.
2. Write one child card per part from `tasks/TEMPLATE.md` with the next free number on `tasks/BOARD.md`, phase 7. Each card repeats these rules: real student data stays on hardware in Kazakhstan, Modal gets public or synthetic data only, each paid run needs the owner's yes, the licence of every model and data set is recorded, nothing writes a grade or a risk signal. Costs below are estimates of 28 December 2026.
3. Card "Tutor answers from course files" (Yerdaulet; needs T-067, T-075, T-096, T-127, T-128).
   - Start with a decision record: the tutor is not in the agreed list of services yet.
   - Index only material that is released to students, by course and page. Answer with links to pages, hints before solutions, and "not found in the course" when no source supports the claim.
   - Check the lock before every message in a local table filled by exam events: closed for a student during an open attempt and for a group during a supervised exam, closed when the state is unknown. Web, MCP and bot use the same check.
   - Measure on RAGBench_Kazakh and 200 own questions checked by teachers, against plain search and a model without sources. Targets: recall@5 at least 0.90, supported claims at least 0.95, refusal in all lock tests. A marker text in a private rubric and in an answer key never appears in 500 hostile questions. Estimate: 4.74 dollars.
4. Card "Tutor screen" (Syrym; needs the card above). Page links are more visible than the answer. The closed state names its reason. A teacher sees topics only when at least five students asked, and no names.
5. Card "Tutor learning trial" (Syrym; needs both tutor cards and T-047). Plan and outcome are registered before the start, ethics approval is given, groups are drawn by lot, and the control group gets access later. The report includes harm: in one published trial with 2,379 students access to a tutor lowered final grades by 0.37 SD.
6. Card "OCR benchmark and service for scans" (Yerdaulet; needs T-067). Compare the simple OCR of T-067 with open models on print, scan, phone photo and handwriting in three languages.
   - Report character and word error with intervals, errors on Kazakh letters, invented words and student mistakes that the model silently repairs. In the KazakhOCR paper Tesseract wins on character error and loses on word error, so one number is not enough.
   - The service reads only pages without usable text, stores model version and confidence, and marks text as machine-read. Uncertain text is never the only evidence of a signal. Estimate: 2.37 dollars.
7. Card "Speech benchmark and defence transcript" (Yerdaulet; needs T-047, T-062). GigaAM-Multilingual-v2 against Whisper large-v3 on FLEURS, mixed Kazakh and Russian speech and consented rehearsals of the team. Audio is deleted after 14 days, proven by a test of the deletion job. No score for speech, confidence or emotion. Estimate: 1.22 dollars.
8. Card "AI-text detectors per language" (Yerdaulet; continues `ml/integrity/ai_text` from T-005). Report recall at 1 % false positives by language and length, for second-language writers and after paraphrase. The function is off by default, a test checks it, and a decision record gives the numbers. A measured reason to refuse is a full result. Estimate: 5.76 dollars.
9. Card "Knowledge tracing" (Yerdaulet; needs T-112). simpleKT, AKT and a logistic baseline on XES3G5M and EdNet. Report the AUC gain over item difficulty with an interval and test small courses. The decision record also exists for "not used".
10. Card "Question cards for a defence" (Yerdaulet; needs T-081, T-127). Three questions tied to lines or paragraphs of the own work. The teacher edits or drops them. A card has no score, students cannot read it early, and it has no path to grades or signals. Off by default, with a notice to students and a small rating by teachers.
11. Card "Edit history with consent" (Yerdaulet for the store, Syrym for the screen; needs T-047, T-091, T-093).
    - Versioned notice in three languages, consent per assignment. Insert, delete and paste blocks have rounded times. A test proves that no key timing and no pasted text is stored.
    - Student and teacher see the same timeline. A refusal changes nothing and is not shown to the teacher. Withdrawal deletes the log and keeps the work. No automatic score comes from it.
12. Add the rows to the board with owner, status and dependencies, and keep the mark "later" of L5, L8, L9 and L10 in `documentation/ml/plan.md` equal to the board.

## Done when

- `tasks/cards/` holds one card for each of the nine parts in steps 3 to 11. This fails today: only this card exists.
- Every child card names data sets with licence, a baseline, a metric, the labels it needs and the result that would stop it.
- The label table exists, and the owner's order is written in the history entry.
- `documentation/ml/plan.md` and the board give the same scope for each line.
- `node scripts/ai/check.mjs` passes.

## Do not

- No GPU run, download of a restricted data set or recording of people in this card.
- Do not touch the frozen folders `ml/anomaly/` and `ml/experiments/inflation/results/`.
- No keystroke biometrics, emotion analysis, automatic score of speech or detector of AI-written code.
- Do not show students or teachers a study result as a feature before its decision record exists.
