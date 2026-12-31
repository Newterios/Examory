# History of sessions

Read this when you need to know what was done and why. Newest first, one line per session: `- YYYY-MM-DD [T-NNN title](YYYY-MM/file.md): result`. New entries from [TEMPLATE.md](TEMPLATE.md).

- 2026-12-31 [T-008 Follow-up of T-007 in the scorer](2026-12/2026-12-31-T-008-scorer-follow-up.md): an error on one attempt no longer stops the scorer, two limits are written down, `deadline_at` has a test; #31 waits for the approvals
- 2026-12-31 [T-007 Scorer deadline guard, readiness, bounds and retry fixes](2026-12/2026-12-31-T-007-pr-31-scorer-fixes.md): added `deadline_at`, near-deadline/crowd peer guard, processing-time readiness (`8 s` lateness), 500-peer bound, null-group rejection and `OperationalError` retry
- 2026-12-31 [T-008 Preparation of the merge of the platform core](2026-12/2026-12-31-T-008-core-merge-preparation.md): the core has the present `main`, CI by the rules of T-002 and Go 1.26.12; the login limits of #69 are repaired; the merges wait for T-007 and the approvals
- 2026-12-31 [T-006 Follow-up cards](2026-12/2026-12-31-T-006-follow-up-cards.md): T-158 is new and T-037 depends on it; some existing cards have more exact checks
- 2026-12-31 [T-006 Session, admin and event-consumer defects of the Go core](2026-12/2026-12-31-T-006-pr-31-core-fixes.md): fixed on `T-006-core-fixes` for #31, unit and integration tests pass; the pull request waits for the owner
- 2026-12-31 [T-155 Skills for the remaining tools](2026-12/2026-12-31-T-155-skills-for-remaining-tools.md): each planned technology has a skill or its official documentation; `openfga` was added to the library, `clickhouse-best-practices` was not
- 2026-12-31 [T-004 #62 and #35 documents](2026-12/2026-12-31-T-004-pr-62-35-documents.md): the AI log names the AI Use Statement (#62), the stage 2 backlog points to the task board (#35), the state documents count both as merged
- 2026-12-31 [T-002 Main protection and CI](2026-12/2026-12-31-T-002-protect-main-and-ci.md): added web, analytics, supply-chain workflows, `scripts/ci/ml_tests.py`, pinned all Actions and prepared `.github/rulesets/main.json`; the ruleset is applied after T-157
- 2026-12-30 [T-003 Architecture record and privacy](2026-12/2026-12-30-T-003-architecture-record-and-privacy.md): merged with #73 and #74; the decision records are accepted, `docs/` names the first step and the target; the clean-up of the git history moved to T-157
- 2026-12-28 [T-001 Agent workspace](2026-12/2026-12-28-T-001-agent-workspace.md): living documentation, extended specification, 151 task cards, checked skills, hooks without AI attribution; merged with #72
