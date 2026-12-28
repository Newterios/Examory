# T-003 Target architecture and wider scope are recorded, personal data is out of the repository

Owner: Aitbek. Phase: 0. Depends on: T-001. Size: M. YouTrack: none.

## Goal

The supervisor knows about the wider scope before the formal documents change. Records ADR-001 to ADR-023 and the list of assignment kinds and question types are accepted, `docs/` agrees with them, and documents with personal data are no longer in `main`.

## Read

- `documentation/architecture/decisions/README.md`
- `documentation/product/assignments.md`
- `documentation/security/privacy.md`
- `docs/10_supervisor_feedback.md`
- `docs/03_architecture/architecture.md`
- `docs/07_analysis/technology_comparison.md`
- `documentation/security/private/T-003.md` (local file, ask Aitbek when it is missing)

## Do

The order matters: note, answer, then `docs/`. The privacy part (steps 6 to 8) does not wait for the answer.

1. Draft the note to the supervisor in the chat, in Russian, at most one page. It is not committed. Content: the owner decided on 28 December 2026 to drop the limit of one server; what this adds (Kubernetes, timetable, defence sign-up, excused absence, code tasks); what stays the same (a person decides on every signal, M4 scenario, article); how it answers his remark of 23 October 2026 about five runtimes and four stores on one small server; what stays outside the diploma. Ask for a clear yes or for changes.
2. The owner sends the note. After the answer add one row to the feedback table in `docs/10_supervisor_feedback.md` with date, summary and decision.
3. Set the status in the 23 records and in the index: `accepted` where he agrees, a corrected record where he asks for a change. "Accepted" without his recorded answer is not allowed by the rules in the index.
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
- `docs/10_supervisor_feedback.md` has a row about the target architecture with a date after 28 December 2026.
- `grep -rn "Kubernetes is out of scope" docs` finds nothing, and each record in the index has a status that matches the recorded answer.
- All new numbers in `docs/` are marked as targets or have a source.
- `node scripts/ai/check.mjs` exits with 0. The owner has the history plan and has answered yes, no or later.

## Do not

- Do not send the note, rewrite history or force-push. The owner does the first and decides on the others.
- Do not change `docs/` for the wider scope before the note is sent.
- Do not touch `docs/11_paper/`. It is frozen.
- Do not describe in a commit or pull request which personal data was removed or where it was.
- Do not present the target design as built. Today `main` has no platform service.
