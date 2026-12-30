# Now

Read this at the start of every session. It says only what is true today. Claude Code prints the marked block by itself.

<!-- session:start -->
Checked against origin/main c5d02ff on 2026-12-28.

- Main holds documents, the behaviour simulator (`sim/`) and offline ML (`ml/`). It has no platform service, no web client.
- 36 pull requests are open. The platform core is #31 (auth, quizzes, grading, anomaly scorer, gateway, `Makefile`). Everything else builds on it. Order and defects: `documentation/state/pull-requests.md`.
- Next milestone M4, 31 January 2027, on staging: a student signs in, opens a course, takes a quiz; the scorer raises a signal; the teacher sees the evidence and decides.
- Present phase: 0, land what exists. T-001 (this workspace) is merged. T-003 is in progress on its own branch: the privacy part is done there, the wider scope in `docs/` is not. Next are T-002, T-006 and T-007 on `tasks/BOARD.md`.
- The target design (`documentation/architecture/overview.md`) is planned, not built. The owner dropped the one-server limit on 28 December 2026; the supervisor agrees with the wider scope, and `docs/` still describes one server until T-003.
- No detector in an open pull request keeps a 5 % false-positive rate on a quiz it has not seen. Signals in a demo are labelled as not calibrated. Numbers: `documentation/ml/results-today.md`.
- `main` is not protected on GitHub. CI has no job for `web/` and `analytics/`.
- Paper deadline for IEEE SIST 2027: 12 February 2027 (`docs/11_paper/sist2027/README.md`).
<!-- session:end -->

## People

Aitbek leads: architecture, Go core, infrastructure, security. Syrym: web client, UX, analytics, map. Yerdaulet: ML and supporting services. The supervisor and his comments are in `docs/10_supervisor_feedback.md`.

## Waiting for a person

| What | Who |
|---|---|
| Date of the supervisor's agreement for the row in `docs/10_supervisor_feedback.md` | Aitbek |
| Which of the proposed decision records the agreement covers; answer to the plan of step 8 in T-003 | Aitbek |
| Real anonymised quiz logs for evaluation | the School |
| Decision on consent, retention and personal data | the university |
| Number of students who start an exam at the same time | the university |
| Campus map file | Aitbek |
| H200 cards: whether and when | Aitbek |

## How to keep this page true

Replace statements, do not append. Keep the marked block under 40 lines. Change "Checked against" only after looking at `git log` and `node scripts/ai/prs.mjs`.
