# T-003 Target architecture and wider scope are recorded, personal data is out of the repository

Owner: Aitbek. Phase: 0. Depends on: T-001. Size: M. YouTrack: LMS-57.

## Goal

The supervisor's agreement with the wider scope is on record. Records ADR-001 to ADR-023 and the list of assignment kinds and question types are accepted, `docs/` agrees with them, and documents with personal data are no longer in `main`.

## Read

- `documentation/architecture/decisions/README.md`
- `documentation/product/assignments.md`
- `documentation/security/privacy.md`
- `docs/10_supervisor_feedback.md`
- `docs/03_architecture/architecture.md`
- `docs/07_analysis/technology_comparison.md`
- `documentation/security/private/T-003.md` (local file, ask Aitbek when it is missing)

## Do

The owner reported on 28 December 2026 that the supervisor agrees with the wider scope, Kubernetes and the defence queue included. No note is needed. The privacy part (steps 6 to 8) can go first.

The owner reported on 30 December 2026 that the supervisor leaves the technical decisions to the professional judgement of the team. This answers step 3 and the second half of step 1. The date of the conversation is still missing.

Blocked since 31 December 2026: steps 1 to 8 are merged with #73 and #74. Only the date of the conversation is missing in row 6 of `docs/10_supervisor_feedback.md`. The owner answered "later" to the plan of step 8; T-157 holds that work. Tasks that depend on T-003 can start.

1. Ask the owner for the date of the conversation and for anything the supervisor asked to change.
2. Add one row to the feedback table in `docs/10_supervisor_feedback.md` with that date, a summary and the decision. Write only what the owner said. Relate it to his remark of 23 October 2026 about five runtimes and four stores on one small server.
3. ADR-001, ADR-016 and ADR-017 are already `accepted`. For the other records ask the owner whether the agreement covers them, then set the status in the record and in the index.
4. Record the assignment kinds (`text`, `file`, `code`, `live_code`, `quiz`, `uml`, `project`, `offline`) and the question types in `documentation/product/assignments.md`. Each gets its phase and the requirement it serves. The approved specification ends at FR-58; new requirements are in `documentation/product/requirements/` from FR-59 on. Link each type to one of them, add a missing one, and ask all three members for a review. None may contradict FR-26.
5. Correct `docs/` where the scope changed, always with a link to the record:
   - `docs/03_architecture/architecture.md`: runtimes in the diagram, section 3.4 (Rust and ONNX), section 5 (single VPS, "Kubernetes is out of scope"), section 6 (resource fit, serving);
   - `docs/01_proposal/proposal.md`: outcome with Docker Compose, out-of-scope list, architecture sentence;
   - `docs/07_analysis/technology_comparison.md`: D1 to D6 and the arguments that rest on one VPS;
   - `docs/02_requirements/technical_specification.md` section 5: keep the approved numbers for 100 users and 20 events/s as the first step, add the new load, availability and recovery values as targets from `documentation/architecture/overview.md` and `documentation/product/exams.md`;
   - `docs/08_verification/verification_plan.md` (test environment), `docs/09_project_management/project_management.md` (risk R7, staging, responsibilities of the three members), the technology table in `README.md`.
6. Remove personal data from `docs/` on `main`. The owner has the list of places in the private note; they are not named here. The owner keeps the originals outside the repository.
7. Search the rest of the repository for personal data as the private note describes. Report findings to the owner with path and kind of data, without repeating the value. Do not report them in a commit, pull request or issue.
8. Write a plan for cleaning the git history into the private note: affected paths, tool, effect on open pull requests, tags, forks and copies held by GitHub, the best moment, who has to clone again. Stop there and wait for the owner's yes.

## Done when

- The owner confirms that every place on the private list is clean on `main`. The checks are in the private note.
- `docs/10_supervisor_feedback.md` has a dated row about the target architecture.
- `grep -rn "Kubernetes is out of scope" docs` finds nothing, and each record in the index has a status that matches the recorded answer.
- All new numbers in `docs/` are marked as targets or have a source.
- `node scripts/ai/check.mjs` exits with 0. The owner has the history plan and has answered yes, no or later.

## Do not

- Do not rewrite history or force-push. The owner decides on both.
- Do not invent the date or the words of the supervisor.
- Do not touch `docs/11_paper/`. It is frozen.
- Do not describe in a commit or pull request which personal data was removed or where it was.
- Do not present the target design as built. Today `main` has no platform service.
