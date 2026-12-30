# T-148 Students and teachers try the product and serious problems are fixed

Owner: Syrym. Phase: 6. Depends on: T-047, T-076, T-083, T-085, T-090, T-094, T-111, T-121, T-123, T-139. Size: L. YouTrack: LMS-195.

## Goal

At least five students and three teachers do set tasks in the product, their serious problems are fixed, and hypothesis H2 about review time gets a measured answer with an interval.

## Read

- `docs/08_verification/verification_plan.md` (H2, outcome metrics, pilot)
- `docs/02_requirements/technical_specification.md` (NFR-14, NFR-15)
- `documentation/security/privacy.md` (real data, consent, minors)
- `documentation/security/exam-integrity.md` (tests before release)
- `docs/07_analysis/user_research.md`
- `web/docs/accessibility-checklist.md` (on main after #66, moved by T-070)

## Do

1. Read the switch and the answers of T-047 first. Without a recorded written yes the pilot uses invented courses and accounts, and every report says "synthetic data". Test persons are still real people: they get an information text, agree, and can stop.
2. Prepare the invitation, consent text and schedule in three languages. The owner invites the people. Adults only until consent for minors is solved. No open critical or high finding of T-139 may exist.
3. Student tasks: find today's lesson and deadline, hand in a file over a broken connection, file an excuse, choose a defence day, take a practice exam with the network cut once, read the own result, ask about a mark.
4. Teacher tasks: fill a syllabus and change one group's deadline, mark attendance, grade with a rubric, publish a group with a passkey, build a code task, review a signal. Registrar task: move a day and see what it touches.
5. Spread people over Kazakh, Russian and English, phone and laptop. Record per task: done alone, done with help, not done, time, wrong turns. Do not record names, voice or screen without separate consent. Use random person codes and keep the key outside the repository.
6. Accessibility by hand on the main flows of students and teachers: keyboard only, screen reader, 200 % zoom, 360 px width, light and dark. Go through every WCAG 2.2 AA criterion and write passed, failed, not applicable or not tested, with browser and reader version.
7. H2 study: at least two teachers, at least 20 cases each, four planted false signals among them. Each teacher reviews some cases with explanation and evidence and others with raw attempt data. Fix order and assignment by a random draw before the start, balance them, and never show one case twice to one person. Measure active time from opening to decision.
8. Freeze the analysis script before the first case: median difference with a bootstrap interval, agreement with an interval, number of planted false signals that were confirmed. The criterion is a 30 % shorter median review time. With two teachers say plainly that the result is small and what it cannot show.
9. Classify problems: critical (task impossible, data lost, wrong meaning of a signal), serious, minor. Fix all critical and serious ones with a test where a test can show it, then repeat the task with a person who did not see it before.
10. Ask teachers to rate 20 sampled recommendations as useful, neutral or wrong (target 70 % useful or neutral) if T-112 data is in the stand.
11. Write `docs/06_reports/pilot-and-usability.md`: people by role and language, tasks, numbers, problems and fixes, H2 result, what was not tested. Tick `web/docs/accessibility-checklist.md` only for checks that a person did.
12. Delete raw notes and the person key after the report by the term in the consent text.

## Done when

- The report has results for at least five students and three teachers, or it says how many took part and that the target was missed. This fails today: every manual item of the accessibility checklist is open.
- Each WCAG 2.2 AA criterion has a result with date, browser and reader.
- No critical or serious problem is open, and each has a repeat test.
- The H2 result has a median, an interval and the number of cases, and the analysis script has a commit older than the first case.
- The report states how many planted false signals the teachers confirmed.
- No name, voice, contact or real grade is in the repository.
- If real data was used, the report links the recorded permission of T-047; otherwise it says synthetic.

## Do not

- Do not invite people, send messages or collect consent yourself. The owner does it.
- Do not switch real data on without the written yes.
- Do not change grades, attendance or official records of the university in a pilot.
- Do not repeat the H2 analysis with new rules until it succeeds.
- Do not present answers of team members as answers of users.
