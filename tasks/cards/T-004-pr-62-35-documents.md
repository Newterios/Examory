# T-004 #62 and #35: AI log wording and stage-2 backlog are merged

Owner: Aitbek. Phase: 0. Depends on: T-002. Size: S. YouTrack: LMS-58 (related: LMS-40, LMS-38).

## Goal

Two pull requests that contain only documents are in `main`. A reader of the old backlog sees at once that the task board replaced it.

## Read

- `docs/ai-log.md`
- `docs/09_project_management/backlog_stage2_ml.md` (on the branch `LMS-38-stage2-backlog`)
- `documentation/state/pull-requests.md`
- `tasks/merge-order.txt`

## Do

In each of the two branches first bring `origin/main` in (`git merge origin/main`): the board, the rules, `scripts/ai/` and the git hooks come from there.

1. #62, branch `LMS-40-ai-use-statement`, base `main`. It changes one sentence in `docs/ai-log.md`: "AI Declaration Form" becomes "AI Use Statement". Syrym approved it. Check that the difference is still this one line and that the new checks of T-002 are green. If the protection dismissed the approval because `main` was merged in, ask Syrym for a new one.
2. #35, branch `LMS-38-stage2-backlog`, base `main`. It adds `docs/09_project_management/backlog_stage2_ml.md` with the cards E-00 to E-23. It has no review.
3. In #35 add one line directly under the title: "Replaced on 28 December 2026 by the task board in `tasks/BOARD.md`. This page stays as the record of how stage 2 was planned." Use a relative link to the board.
4. Leave the old rules in the text, for example the order of work and branch names. Practice differed: the branches are named `E-NN`, most target `main`. The new line covers this.
5. The backlog calls Yerdaulet the owner of seven Go services or features, while `docs/09_project_management/project_management.md` gives him only ML work. Do not correct it here; T-003 updates the responsibilities. Say so in the pull request.
6. Check the relative links in the new page: `project_management.md`, `../08_verification/verification_plan.md`.
7. Ask one member other than the author for a review of #35.
8. Ask the user for a yes for each merge. Merge #62 first, then #35, with merge commits.
9. Set both rows in `documentation/state/pull-requests.md` to merged, remove 62 and 35 from `tasks/merge-order.txt`, and correct the number of open pull requests in `documentation/state/NOW.md`.

## Done when

- `gh pr view 62 --json state` and `gh pr view 35 --json state` both show `MERGED`. Both are open today.
- `git grep -n "AI Use Statement" origin/main -- docs/ai-log.md` finds the sentence, and the old form name is gone from that file.
- The first ten lines of `docs/09_project_management/backlog_stage2_ml.md` on `main` name `tasks/BOARD.md`.
- `node scripts/ai/check.mjs` exits with 0 and all relative links of the backlog page open.
- `node scripts/ai/prs.mjs --train` starts with #38.

## Do not

- Do not rewrite `docs/ai-log.md`. It describes how AI was used in the PA1 report; the authors answer for its content.
- Do not turn the E cards into new tasks or change YouTrack.
- Do not squash. Other branches build on commits of the repository, and the history of `main` uses merge commits.
- Do not merge without the user's yes, also when the approval is there.
