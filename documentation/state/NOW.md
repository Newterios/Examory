# Now

Read this at the start of every session. It says only what is true today. Claude Code prints the marked block by itself.

<!-- session:start -->
Checked against origin/main 0145a19 on 2026-12-31.

- Main holds documents, the behaviour simulator (`sim/`) and offline ML (`ml/`). It has no platform service, no web client.
- 34 of the 36 pull requests listed in `documentation/state/pull-requests.md` are open; #62 and #35 are merged. Newer ones, for example #80 and #81, are not in this count: `node scripts/ai/prs.mjs` shows all. The platform core is #31 (auth, quizzes, grading, anomaly scorer, gateway, `Makefile`). Everything else builds on it. Order and defects: `documentation/state/pull-requests.md`.
- Next milestone M4, 31 January 2027, on staging: a student signs in, opens a course, takes a quiz; the scorer raises a signal; the teacher sees the evidence and decides.
- Present phase: 0, land what exists. Merged into `main`: T-001 (#72), T-003 (#73, #74, #75), the CI of T-002 (#76, #78), T-155 (#77) and T-004 (#62, #35). T-006 (#79) and T-007 (#82) are merged into the branch of #31 and reach `main` with T-008. #31 now waits for the contract approvals of all three members and two reviews.
- T-157 replaces the git history of all branches soon. Push finished work before it, and do not start long work on an old clone. Aitbek names the moment; from then on nobody pushes until the new clone.
- The target design (`documentation/architecture/overview.md`) is planned, not built. Decision records ADR-001 to ADR-023 are accepted; some wait for the university, a lawyer or a hosting offer (`documentation/architecture/decisions/README.md`). The acceptance of the diploma still rests on FR-1 to FR-58 and on 100 users.
- No detector in an open pull request keeps a 5 % false-positive rate on a quiz it has not seen. Signals in a demo are labelled as not calibrated. Numbers: `documentation/ml/results-today.md`.
- `main` is not protected on GitHub yet. The CI jobs for `web/`, `analytics/`, `ml/` and the supply chain run since #76. The ruleset `.github/rulesets/main.json` is prepared and waits for T-157, because it blocks a force-push of `main`.
- Paper deadline for IEEE SIST 2027: 12 February 2027 (`docs/11_paper/sist2027/README.md`).
<!-- session:end -->

## People

Aitbek leads: architecture, Go core, infrastructure, security. Syrym: web client, UX, analytics, map. Yerdaulet: ML and supporting services. The supervisor and his comments are in `docs/10_supervisor_feedback.md`.

## Waiting for a person

| What | Who |
|---|---|
| Moment without pushes for T-157, then new clones | all three |
| Review of the changes of #74 after the merge | Syrym, Yerdaulet |
| Real anonymised quiz logs for evaluation | the School |
| Decision on consent, retention and personal data | the university |
| Number of students who start an exam at the same time | the university |
| Campus map file | Aitbek |
| H200 cards: whether and when | Aitbek |

## How to keep this page true

Replace statements, do not append. Keep the marked block under 40 lines. Change "Checked against" only after looking at `git log` and `node scripts/ai/prs.mjs`.
