# T-125 #45: face presence is measured on consented clips before any use

Owner: Yerdaulet. Phase: 5. Depends on: T-122. Size: M. YouTrack: LMS-174 (related: LMS-41).

## Goal

The team knows how often the face-presence baseline is wrong, per person, before anybody sees its output. #45 is merged with that result, or closed with the result written down.

Pull request: #45, draft. Branch `E-19-face-presence`, base `main`. It is independent of the services.

## Read

- `ml/proctoring/detect.py`, `ml/proctoring/evaluate.py` and `ml/proctoring/README.md` (branch `E-19-face-presence`)
- `ml/proctoring/fixtures/risk.proctoring.v1.json` (same branch)
- `docs/03_architecture/events.md`, section `risk.proctoring`
- `documentation/security/privacy.md`, section Consent

## Do

1. Defect E19-1, `ml/proctoring/README.md`: the accuracy per person was never measured, although the backlog card asks for it. Write a recording plan: several team members, good and poor light, glasses, looking down to write, turning away, leaving the picture, a second person. Fix the split now: some people only for validation, others only for the test.
2. Record only after a written consent of each person in the picture that names purpose, place, access and deletion date. Clips and manifests stay on own hardware in Kazakhstan, outside the repository. A person can withdraw; then the clips are deleted and the numbers are calculated again.
3. Two people annotate intervals in the format of `evaluate.py` (`from_ms`, `to_ms`, `kind`). Report how far they agree.
4. Extend `evaluate.py`: results per person with intervals between people, false events per hour, and results for the situation "looking down". Keep the present sums by milliseconds. The report holds aggregates and random codes, no names and no picture.
5. Defect E19-2, `ml/proctoring/detect.py:97` and `:134`: every interval of 1 second creates an event, and its level is always `medium`. One look down of 1.2 seconds in a 60-minute exam gives a medium event with score 0.0003, so every student would be flagged. Choose the minimum length and the cutoffs for each level on the validation people, store them in a versioned file, and return `risk: null` below them.
6. Defect E19-3, `ml/proctoring/requirements.txt`: `numpy` is 2.2.6 here and 2.3.5 in `ml/requirements.txt`. The anomaly model needs the pinned versions. First try one shared environment with 2.3.5 and run both test sets. If OpenCV does not allow it, state in the README that this module needs its own environment and why.
7. Add `docs/03_architecture/schemas/risk.proctoring.v1.schema.json` with the skill `change-contract`. Allowed kinds for this detector: `absent` and `multiple_faces`. The kind `deepfake` left the contract with T-031.
8. Read consent and recording reference from `exam-sessions` (T-122). Keep the manifest file only for the offline study.
9. Let `integrity-review` accept category `risk.proctoring` with target type `exam_session` in a new migration, and send the fixture through the whole review (FR-52, AC-10).
10. Move the tests into the common ML job of CI, or keep the separate workflow with actions pinned by commit.
11. Decide with the numbers. Write the limit for "useful" into the README before opening the test people. If it is missed, keep the fixture and schema, close the detector part, and record the reason in `documentation/ml/results-today.md`.

Tests that are missing today: a real face, two faces, looking down, poor light. The repository gets only generated video, so those checks run on the private set and report their numbers.

## Done when

- [ ] Regression test: 60 minutes with one absence of 1.2 seconds gives no event (fails today).
- [ ] The level depends on length and count, with one test on each side of every cutoff.
- [ ] The fixture passes the schema, reaches `integrity-review` and can be confirmed and dismissed. No grade changes.
- [ ] The README table lists people as random codes with false events per hour, precision and recall, or says that no clips exist and the detector is off.
- [ ] A fresh environment made as the README says passes the tests of `ml/proctoring` and of `ml/service`.
- [ ] `git log --all --stat` on the branch shows no video, frame, face crop or name.
- [ ] #45 is merged or closed after the owner's yes, and `documentation/state/pull-requests.md` says which.

## Do not

- Do not commit or send clips to Modal, a chat or an AI tool.
- Do not add gaze, emotion, identity or deepfake detection.
- Do not switch the detector on for students. In shadow mode it needs the approval of the university and T-116.
- Do not use public videos of strangers.
