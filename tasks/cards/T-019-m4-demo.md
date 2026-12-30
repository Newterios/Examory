# T-019 M4 demo works on staging and is recorded

Owner: Aitbek. Phase: 0. Depends on: T-017, T-018. Size: M. YouTrack: LMS-68 (related: LMS-38).

## Goal

By 31 January 2027 the whole M4 scenario works on staging: a student logs in, opens a course and takes a quiz, the scorer raises a signal, the teacher sees the evidence and decides, and the grade stays unchanged. The run is recorded with tag, commit and date.

## Read

- `docs/09_project_management/project_management.md` (sections 3 and 3a, scope of M4)
- `documentation/operations/runbooks.md`
- `documentation/ml/results-today.md`
- `docs/08_verification/verification_plan.md` (section 5, what counts as verified)

## Do

1. Freeze the candidate: `main` is green with the job `m4-browser`. Propose a tag that starts with `v`. Create and push it only after the owner's yes.
2. Deploy the tag with `scripts/deploy-staging.sh <tag>` after a second yes. Compare the commit on the server with the tag.
3. Seed staging with `scripts/seed-demo.mjs --allow-host`. Only synthetic people.
4. Rehearse with Playwright against staging: `web/e2e/m4.spec.ts` of T-018 with another base address. Run it at least three times on different days.
5. Write the demo script, one page, into `docs/06_reports/m4-demo-2027-01.md`. Each step has the person, the page, what is said and what must be visible:
   - the student logs in, opens the course, reads a material, starts the quiz;
   - the student answers quickly, a second synthetic student submits within 5 s;
   - the result appears for the student without any word about a signal;
   - the teacher opens the signal, reads the explanation, the answer times and the peer, writes a reason and decides;
   - the student's score is shown again, unchanged;
   - a refusal: the second teacher opens the address of the signal and gets "not found".
6. Prepare the case that something fails: a finished attempt with an open signal from the rehearsal, and the recording. Say openly when a prepared case is shown.
7. Record the screen of one full run. No tokens, passwords, server address or real people in the picture. The video stays outside git, the report names file name, length and SHA-256.
8. The report states:
   - tag, commit, date and time, browser, who ran it;
   - which requirements of M4 were shown and which were not. FR-28 is partial, because teachers do not see pending or failed scoring yet. FR-17 counts only if #56 is in the tag;
   - data is synthetic and signals are not calibrated. On 20 simulated quizzes with 12 % anomalies the demo forest flagged 22.7 % of ordinary attempts, far above the nominal 5 %. Take a newer number from `documentation/ml/results-today.md` if T-007 changed it;
   - the time from submission to visible signal in the recorded run, as one observation, with the target NFR-3 (10 s at p95) named as a target.
9. Update `documentation/state/NOW.md` and the M4 row in the project management page if the owner agrees to change the formal document.
10. Give the owner a short text for the supervisor. The owner sends it.

## Done when

- `docs/06_reports/m4-demo-2027-01.md` exists with tag, commit and date, and the commit equals the one on staging. Today there is no deployed tag and no report.
- Three Playwright runs against staging passed, with dates in the report.
- The recording shows all six steps in one take.
- The report contains the words "synthetic" and "not calibrated" next to the signal.
- The score before and after the decision is equal in the recording and in the test.

## Do not

- No new features in this task. A defect found in rehearsal becomes a small pull request with a test.
- Do not deploy from a branch and do not turn on the simulation clock for the demo.
- Do not say that the system detects cheating. It shows a signal, the teacher decides.
- Do not publish the video or send messages without the owner's yes.
