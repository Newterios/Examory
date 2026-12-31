# T-121 A teacher understands a signal and its limits in one view and decides with a reason

Owner: Syrym. Phase: 5. Depends on: T-072, T-116, T-118, T-119, T-120. Size: L. YouTrack: LMS-170.

## Goal

A teacher opens one case, reads the student's work first, then the evidence with its limits, and confirms or dismisses it with a reason. The desk also measures whether evidence saves review time (hypothesis H2). Requirements: FR-356 to FR-358.

## Read

- `documentation/security/exam-integrity.md`: from signal to decision, what must never look suspicious
- `documentation/ml/serving.md`: states a teacher sees
- `web/src/components/grading/RiskReviewDetail.tsx` and `web/src/lib/grading/types.ts` (arrive with #65)
- `docs/08_verification/verification_plan.md`, row H2
- `documentation/web/design.md`

## Do

1. Build a queue page and a case page in the signed-in application. Queue filters: category, course, group, period, severity, review state, processing state (FR-46). They live in the page address.
2. Take data from the read view for risk review (T-073) with names. No id is shown to a person. Fill the known gap of plagiarism signals: `attempt` is null there, so the view must return student, assignment, submission time, late mark and a route to the text. Without them a teacher decides blind.
3. Order of the case page: the work or the attempt, then evidence, then limits, then the decision. The page opens at the work.
4. Write a registry `EvidenceView`: key (risk category, schema version) to a component. An unknown pair shows a neutral list of fields and "this kind of evidence is not supported here yet". It never prints `[object Object]` and never says that there is no evidence.
5. Views: answer timing per question with expected range (`risk.behavior_anomaly`), matched passages side by side (`risk.plagiarism`), matched code lines with starter code in grey, variant comparison (`risk.variant_leak`), segments of a session (`risk.proctoring`).
6. Beside each view show: observed and expected value, reference size, false-positive rate with how it was measured, detector and version, number of answers left out because of buffering or an incident, and possible honest reasons. For similarity show the evidence policy in place of a false-positive rate.
7. Show the six processing states with own texts. "No signal" says that this proves nothing. Mark a signal whose reference is simulated.
8. Decision form: confirm or dismiss with a written reason, release to the student and open answers from T-120. Send `If-Match`. On 412 load the new state and keep the typed text. A background error never clears it.
9. Keep the grade out: no points, no grade field and no link that carries the signal into the grading form. Signals of a work open only after its points are saved (T-064).
10. Never use the words cheat, guilty or fraud, nor a "probability of cheating", in English, Russian or Kazakh texts. `score` is a relative ranking and is not shown as a percentage.
11. Measure H2: store per case the time the page was open and active, whether evidence was shown, and the decision. Tell teachers about it and store no other behaviour. Prepare a study mode with two orders of 20 cases, one with evidence and one with raw attempt data, including four planted false signals.
12. Quality page for the model owner: confirmed and dismissed counts with intervals by detector version, share of silent quizzes, repeated dismissed marks without names. No list of students.

## Done when

- [ ] A plagiarism signal shows student, assignment, time and both passages (fails today: #65 reads only `evidence.features`).
- [ ] A test feeds each category, an unknown category and a newer schema version; every page renders without `[object Object]`.
- [ ] A test over all message files finds none of the forbidden words.
- [ ] A 500 and a 412 during saving leave the typed reason in the form.
- [ ] Keyboard only: a case is opened, read and decided. axe finds no serious problem.
- [ ] A signal with 7 buffered answers says that 7 answers were left out.
- [ ] A test finds no request to `gradebook` from the desk, and a teacher of another course gets the page for a missing object.
- [ ] The study mode exports times without names. H2 is reported only after at least 2 teachers and 20 cases each. Target: median review time 30 % lower.

## Do not

- Do not add a total score of a student or a view across attempts.
- Do not add "confirm all". Each case has its own decision.
- Do not send evidence text in URLs, page titles, event streams or logs.
- Do not call the study finished without the teachers. Report it as not run.
