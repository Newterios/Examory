# T-141 A recorded acceptance run closes the diploma scope

Owner: Syrym. Phase: 6. Depends on: T-019, T-112, T-117, T-124, T-125, T-126, T-128, T-129, T-137, T-138, T-140, T-143, T-146, T-148, T-154. Size: L. YouTrack: none.

## Goal

The acceptance criteria AC-1 to AC-12 are run on one tagged version, and the commission can read for every requirement which test proved it, on which date and with which result.

## Read

- `docs/02_requirements/technical_specification.md` (section 7 with AC-1 to AC-12, NFR-1 to NFR-16)
- `docs/08_verification/verification_plan.md` (section 5: protocol of an acceptance run)
- `documentation/product/specification.md` (AC-13 to AC-26, proposal of the owner)
- `docs/06_reports/article-experiment-2026-11.md` (form of a report)
- `documentation/history/INDEX.md`

## Do

1. Make a trace table as a data file: requirement, priority, acceptance criterion, test (file and name, or manual script), report, state. Fill it from the specification. All 52 must requirements and NFR-1 to NFR-16 need a row. FR-20, FR-40, FR-46 and FR-56 have no acceptance criterion; write this as a fact. Add every requirement of the extended part (`documentation/product/requirements/`) as a second table with id, priority, card, test and state (`passed`, `failed`, `not built`).
2. A script checks that each named test exists and that no must requirement has an empty test. It runs in CI. For the second table it fails when a must requirement has neither a test nor the state `not built` with a reason. This does not decide the acceptance of version 1.1.
3. Prepare the protocol data: two independent courses and groups, accounts for student, teacher and admin, text and code submissions, quiz history long enough for the 7 and 30 day windows, one rubric, one exam session. All invented, created by one script.
4. Agree with the owner on the commit. The owner sets the tag. The run uses only images of this tag on staging.
5. Run AC-1 to AC-12 in order. Automated steps give a log and a build link. Manual steps give date, person by role, steps, result and a screenshot with invented data.
6. AC-5 and AC-8 include: one signal confirmed and one dismissed with reasons, and the grade table equal before and after. AC-9 includes a small sample that must stay silent.
7. AC-10 and AC-11 need consent, session, agent signals, withdrawal and the other path. If video capture is not approved, use the fixture for `risk.proctoring`, as the verification plan allows, and call it a fixture.
8. AC-12 takes numbers from the reports of T-137, T-138, T-139, T-140, T-144 and T-148. Do not copy a number without its commit, date and hardware. If the tag differs from the measured commit, run the check again or write the difference.
9. NFR values: use the approved ones as the pass mark, for example p95 500 ms at 100 users, RPO 24 h and RTO 4 h. Put the stricter design targets into a second column.
10. Run AC-13 to AC-26 where the feature exists and report them in a separate table as an extended proposal that the supervisor may not have confirmed.
11. Write the result to `docs/06_reports/acceptance-2027.md`: passed, failed, not run, passed with a fixture. Each failure has a cause, an owner and a card. A failed must requirement means that the MVP is not accepted; say so.
12. After a fix repeat the whole criterion on a new tag, not only the failed step, and keep the first result in the report.
13. Read the hypotheses again: H1 is not supported and the rules were adopted, H3 is taken from its latest report, H2 from T-148. State them with intervals, without a new interpretation.

## Done when

- The report exists for one tag and has a result with date and evidence for each of AC-1 to AC-12. This fails today: none of them has a record in `docs/06_reports`.
- The trace script passes: every must requirement of version 1.1 has an existing test and a result, and every must requirement of the second table has a test or a reason.
- A second team member repeats three criteria chosen by a random draw from the report alone and gets the same results.
- Every failed or not run check has an owner and a card.
- No text in the report calls a target a result, a simulated number real, or a fixture a model output.
- The report contains no real names, addresses or hosts.

## Do not

- Do not change a criterion after seeing its result.
- Do not repair code inside this task beyond a one-line configuration error. Open a card.
- Do not set tags, deploy or publish without the owner's yes.
- Do not touch `docs/11_paper/` or the frozen result folders.
- Do not hide a check that did not run.
