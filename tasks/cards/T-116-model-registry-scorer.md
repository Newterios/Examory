# T-116 The scorer runs in several copies and hides models that are not approved

Owner: Aitbek. Phase: 5. Depends on: T-032, T-035, T-049, T-115. Size: L. YouTrack: LMS-165.

## Goal

Two or more scorer workers share one large exam without a missed peer or a double signal. A model file loads only when it is signed and registered, and its results reach a teacher only after a second person has approved it. Requirements: FR-281, FR-361, FR-362, FR-369 to FR-372.

## Read

- `documentation/ml/serving.md`: scorer, states, certificates, registry, drift
- `documentation/architecture/services/anomaly-scorer.md`
- `ml/service/processor.py`, `ml/service/store.py`, `ml/service/watermark.py` (arrive with #31)
- `documentation/architecture/events-and-apis.md`: `ai.assessment_state`, `lms.audit`

## Do

1. Create `ml/registry/` with its own database: `model_version`, `calibration_reference`, `fpr_certificate`, `approval`, `shadow_score`. States: registered, offline_approved, shadow, advisory, active, retired. Skipping a state is refused; going back to shadow always works.
2. Replace pickle. Rules become JSON, the Isolation Forest becomes ONNX. Check SHA-256 and signature before parsing. Refuse pickle, unsigned and changed files. Block a model with licence class `non_commercial` when the deployment is marked commercial.
3. Promotion after shadow and a new certificate for a live model need two people: `proposed_by` and `approved_by` differ, enforced by a database check. A new certificate changes who is flagged. Write `ml.model_state_changed` to `lms.audit`.
4. Gate from shadow to advisory: at least 20 quizzes and 200 attempts, a flag rate below a limit fixed in advance, a reviewed random sample of flagged and unflagged attempts, a valid certificate, rates by group, a model card.
5. Split the process. Ingestion workers store events and features per attempt. Scoring workers claim one cohort (quiz, group, variant) with `FOR UPDATE SKIP LOCKED` and a lease, and score it once per ready state.
6. Keep one watermark per partition in a table. An attempt is ready when every partition has passed its submission time plus 5 s, or after the lateness limit when a partition is quiet. Cap a future event time at the time of receipt, so one wrong clock cannot open all cohorts.
7. Stop reading the whole cohort for each attempt. The review measured 0.47 s per attempt and 142 s for a cohort of 300. Use stored features and an index for the peers within 5 s. Limit the peer list in the evidence and store the real count; do not fail above 500 peers.
8. Leave out what a student cannot control: answers with delivery mode `buffered`, intervals of an incident or an extension from `exam` (T-049), personal extra time, a second attempt, a common deadline. Say in the evidence how many answers were left out. Too few usable answers give "not enough data". If an event lacks the needed interval, add an optional field with the skill `change-contract`.
9. Publish `ai.assessment_state` v1 with key `target_id`: pending, not_enough_data, abstained, failed, no_signal, signal. `integrity-review` stores it and the review screen reads it.
10. Write scores of a shadow model only to `shadow_score`. No API for teachers or students reads this table.
11. An expired or withdrawn certificate gives `not_enough_data`, never an older threshold. Keep model, reference and threshold behind a signal while its review or an appeal is open, also after retirement.
12. Give behaviour scoring priority over similarity and language-model jobs. Export queue length, age of the oldest cohort and scoring time.
13. Drift (FR-372): compare the scores of each cohort with the reference by the rule in the section Drift of `documentation/ml/serving.md`. Above the limit publish the state `not_enough_data` with the reason `reference_mismatch`, send no signal, and raise a metric that tells the model owner.

## Done when

- [ ] Replay with two and with four workers gives the same scores as one worker on the parity set, no duplicate and no gap (fails today, a second copy repeats the work).
- [ ] Killing a worker during a cohort loses and doubles nothing.
- [ ] 30 simulated attempts that go offline for 5 minutes and return together give 0 new signals.
- [ ] Tests refuse a pickle, an unsigned file, a changed byte, a skipped state and an approval by the proposer.
- [ ] A marker value in `shadow_score` appears in no answer of any teacher or student route.
- [ ] An expired certificate stops publishing at once.
- [ ] A run with 3,000 submissions in 10 minutes is recorded with hardware and commit. Target: p95 of 10 s from submission to visible signal (NFR-3). If it is missed, the report says why.
- [ ] The scorer identity cannot publish to `lms.grades` or `lms.reviews`.
- [ ] A cohort from a clearly different simulated quiz gives `not_enough_data` with `reference_mismatch`, an alert and no signal.

## Do not

- Do not add automatic training or automatic promotion.
- Do not edit `ml/anomaly/`; parity with it is the test.
- Do not let scoring block the end of an attempt. When the scorer is down, submitting and grading go on.
