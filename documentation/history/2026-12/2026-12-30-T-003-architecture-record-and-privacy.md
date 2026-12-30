# 2026-12-30 T-003 Architecture record and privacy

Branches: `T-003-architecture-record-and-privacy`, merged as [#73](https://github.com/Newterios/Examory/pull/73) in 1ad0f20, and `T-003-wider-scope`, merged as [#74](https://github.com/Newterios/Examory/pull/74) in 28a08a0. Author: Aitbek.

## Result

The privacy part (steps 6 to 8) is on `main`. The second part (steps 1 to 5) is on `main` too: decision records ADR-001 to ADR-023 are accepted, and `docs/` separates the first step on one server from the planned target with Kubernetes. The conditions for the acceptance of the diploma did not change.

## Changes

- First part: one outdated document removed, the interview table of `07_analysis/user_research.md` shortened, references corrected
- `docs/10_supervisor_feedback.md`: row 6 about the wider scope and the target architecture
- `docs/03_architecture/architecture.md` v0.3, `docs/01_proposal/`, `docs/07_analysis/technology_comparison.md`, `docs/08_verification/`, `docs/09_project_management/`, `README.md`: first step and target, risks R7 and R10 to R12, areas of the three members
- `docs/02_requirements/technical_specification.md` v1.2: section 5.1 with targets, no changed requirement
- `documentation/architecture/decisions/`: status of the records, table of what each one waits for
- `documentation/product/`: every assignment kind and question type names its requirement, phase and card; FR-420 for the parts of a project
- Cards T-004, T-023, T-053 and T-078: steps that this change made old, check for FR-420

## Decisions

- All 20 proposed records are accepted, because the supervisor leaves technical decisions to the team. Those that depend on the university, a lawyer or a provider name what holds until the answer. Rejected: leaving them proposed, because the cards already build on them.
- The approved values (100 users, 20 events/s, RPO 24 h, RTO 4 h) stay the pass mark. The values for 3,000 students are targets in a second column.
- M4 keeps one staging server with Compose.
- The history of git was not rewritten in this task. The owner decided on 31 December 2026 to do it now and not after the open pull requests; the trial passed, the push is open: [T-157](../../../tasks/cards/T-157-git-history-cleanup.md).
- The findings of the privacy search are only in the private note.

## Checks

| Check | Result |
|---|---|
| `node scripts/ai/check.mjs` | passed |
| `grep -rn "Kubernetes is out of scope" docs` | finds nothing |
| CI of #73 and #74, 6 checks each | passed |
| The checks of the private note on `main` | passed |
| Review of the second part by a fresh agent against the card | 12 findings, all corrected |
| Review by Syrym and Yerdaulet | not done; the owner merged #74 without it |

## Left open

- The date in row 6 is approximate: about 17 December 2026, from the owner's memory.
- Syrym and Yerdaulet look at #74 after the merge. An objection becomes a new change.
- `docs/04_uml/component.puml` and its picture still show Rust/ONNX and pandas. PlantUML is not installed here; `architecture.md` says that the picture is older.
- A code question inside a quiz (FR-253, must) has no card.
