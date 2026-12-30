# T-053 Every assignment shows its criteria, points and defence part before work starts

Owner: Yerdaulet. Phase: 2. Depends on: T-034, T-051. Size: L. YouTrack: LMS-103.

## Goal

A run has one grading scheme with weights that sum up. A teacher drafts, edits and extends an assignment with a versioned rubric, and a student sees all criteria, the points for the work and for the defence, and the rules before starting.

## Read

- `documentation/product/assignments.md`
- `documentation/product/academic-model.md`, sections "Grading scheme" and "Tables and constraints"
- `documentation/architecture/services/assignments.md`
- `documentation/security/grade-ledger.md`, section "Indirect changes"

## Do

1. Work in `services/core/internal/academics`. Requirements: FR-105 to FR-118 and FR-420 in `documentation/product/requirements/assignments.md`.
2. Add the scheme: `scheme` (run, version, state) and `component` (parent, key, title, weight, operator, `keep_best`, `min_percent`). Operators are `weighted`, `points`, `best_of` and `leaf`; free formulas are not accepted. Keys are unique per scheme, one scheme per run is approved, weights of one node sum to 100 at approval (deferred trigger). A trigger must also refuse a changed weight under an approved scheme.
3. Extend `assignment`: run, key, component, kind `text`, `file`, `code`, `live_code`, `quiz`, `uml`, `project` or `offline`, state `draft`, `published` or `archived`. `offline` needs no submission. Projects have parts with their own deadline, criteria and points (FR-420).
4. Add rules of the assignment: defence `none`, `optional` or `required`; attempts and whether `last` or `best` counts; late policy `per_day`, `max`, `cutoff`; team size (1 for a quiz); accepted types, size and number of files; allowed use of AI tools as text; a switch that forbids uploads by agents.
5. Add `rubric_version` and `criterion`: key, title, maximum, optional levels, stage `work` or `defence`. Publication is refused when the criteria of a stage do not sum to its points, when a defence of `none` has points, or when a graded assignment has no component or no criteria. Name both numbers in the error.
6. Define what a missing part means, because totals depend on it. `optional` needs a choice: `bonus` (defence points on top, up to the maximum) or `scaled` (work points scaled to the full maximum). `required` keeps the total open. Store the choice, T-064 calculates with it.
7. A rubric version freezes at the first defence or the first published grade. Provide the interface `FreezeRubric(assignment)` for T-062 and T-064. An edit after that creates a new version, and old work keeps the old one.
8. Allow edits after publication. The answer says which version applies to whom, students with a draft or a submission see old and new wording, and one notice goes out per change. Points, criteria, weights and the need for a defence are the same for all groups of a run.
9. Create `policy_value` (layer, object, audience, key, value, revision range) with one current value per place. Store due, open and cutoff there. Until T-054 a small lookup reads the value of the group, then of the run.
10. Move the rows of the present table `assignments` with an idempotent command. Rows of one course that are equal except for group and deadline become one assignment with one overlay per group. Rows that differ stay separate and are listed. Submissions keep id, attempt number and time.
11. Keep `/api/assignments/v1` readable for old clients: `deadline` is the value for the group of the caller. Answer 422 with `application/problem+json` for a NUL character in title or text, which gave 503 in the review of #59.
12. Extend the publish check and the run copy of T-051. Publish `assignment.published` with the fields that T-031 fixed (`deadline_at`) and the defence mode, through the outbox.

## Done when

- Weights 30, 30 and 30 are refused with the reason, and 30, 30 and 40 pass. It fails today, because no scheme exists.
- An assignment with 60 points for the work and criteria of 55 is refused, and the message holds both numbers.
- A second component with the key `midterm` is refused by the database.
- A student sees criteria with points, the defence part, own deadline, attempts and late rule in one answer before the first submission.
- A teacher corrects a mistyped deadline of a published assignment and the student's next read shows it.
- After `FreezeRubric` an edit gives version 2, and an earlier submission still shows version 1.
- A project with two parts keeps a deadline for each part, and a late first part does not change the state of the second (FR-420).
- An override of the maximum points for one group is refused.
- The data move run twice changes nothing, and the counts of submissions before and after are equal.

## Do not

- No date calculation for single students (T-054), no grades (T-064), no screens (T-078, T-076).
- No column for a risk signal or a grade in `academics`.
- Do not demand three languages for a criterion or an assignment title.
