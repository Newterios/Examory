# T-013 #48: text overlap never accuses the author and says what it did not check

Owner: Yerdaulet. Phase: 0. Depends on: T-012. Size: L. YouTrack: LMS-64 (related: LMS-41).

## Goal

The worker that compares submitted texts names the right source, gives every accepted text a final state and says openly when it did not check a text. It is in `main`, but switched off.

## Read

- `ml/integrity_service/engine.py`, `ml/integrity_service/store.py`, `ml/integrity_service/__main__.py` (branch `E-11-text-integrity`)
- `ml/integrity_service/test_service.py`
- `ml/integrity/minhash.py` (the evaluated version, do not change)
- `ml/integrity/results.md`
- `docs/03_architecture/schemas/risk.plagiarism.v1.schema.json` (branch `E-11-text-integrity`)
- `documentation/architecture/services/integrity-scorer.md`
- `documentation/security/private/T-013.md` (local file, ask Aitbek when it is missing)

## Do

Pull request #48, branch `E-11-text-integrity`, base `main`, built on #43. Its commits a3f8150 and 39f63f8 are also in #50, so merge this first and do not rewrite them. After T-012 first bring `origin/main` into the branch (`git merge origin/main`).

1. Direction. `compare()` always makes the later submission the target. When A submits, B copies, and A submits again, the second version of A is flagged with B as the source. Before comparing target and source, take the earlier submissions of the target's author in the same scope that precede the source, and exclude their shingles like a template. What remains is really new.
   - Decide by `submitted_at`, not by arrival. When B arrives late, the target is the older document, so look up the history of the target's author and not of the current row.
   - If such an earlier submission is still `pending`, wait and retry.
2. Cost. The comparison of one pair of documents has an upper limit, and a pair that reaches it is recorded as not fully checked, never as "no match". The change stays in `engine.py`. Part A of the private note has the details.
3. Attempts. Each document has a limited number of attempts and then the state `failed` with a reason, and the queue goes on. Add `attempts`, `last_error` and `reason` to `integrity_docs` with `ADD COLUMN IF NOT EXISTS`. Part B of the private note has the rest.
4. Templates. They come from a JSON file whose digest is locked at first start, so a new template stops the worker. Add the table `integrity_templates` (assignment id, text, digest, updated_at) and a command that loads one template. The digest check covers only version and scope. A changed template sets the documents of that one assignment to `pending` and removes their bands and unpublished signals.
5. Common text without a template: when the same band is held by many authors of one assignment, treat the window as common text. Make share and minimum number of authors settings, start with half of the authors and at least 8, and write that this choice is not evaluated.
6. Missing source. One unreadable older object puts every later submission with a shared bucket back for 5 s without end. Mark that source `source_missing`, compare with the others, and finish the new row with a note about the skipped source. A temporary storage error is retried with growing delays and the limit of step 3.
7. Long text. Above 64 KiB the state is silently `unsupported`, while #58 and #59 accept 2 MiB. Keep the limit for now and make it visible: internal `GET /submissions/{id}/status` like the scorer in #40, with the states pending, indexed, abstained, not_checked with reason, failed; counters by state and the age of the oldest pending row on `/metrics`. T-022 shows it to the teacher, because a missing signal is no proof (FR-28).
8. Characters. Clean the text before the split into tokens as described in part C of the private note. `overlap_spans` still point into the original text, and pure Russian, Kazakh and English text stays unchanged. Do this in the service and leave `minhash.py` as evaluated.
9. Switch off. Grading without #57 acknowledges `risk.plagiarism` without storing it, and the signal is lost. Put `integrity-scorer` and the MinIO helpers of this branch behind the Compose profile `integrity`, and write in the README that T-020 turns it on.
10. Packages: `urllib3` 2.8.0 in `ml/integrity_service/requirements.txt`. Do not publish MinIO ports to other machines; T-021 replaces MinIO.
11. Correct the README: threshold 0.80 and 50 tokens come from a study with zero recall on its test sets, so the worker finds only long literal copies.
12. Contract review of `submission.created` and `risk.plagiarism` by all three members, one code review, merge after the user's yes.

## Done when

- `python -m unittest ml.integrity_service.test_service -v` passes with PostgreSQL in the workflow "Text integrity service", with these new cases, which all fail today:
  - A1, B1 (copy), A2 give exactly one signal, for B1, in every order of arrival;
  - A2 contains a new passage taken from B: only this passage is reported;
  - the cost and attempt tests of parts A and B of the private note, with the measured time and memory in the pull request;
  - a template is added while the worker runs, and a restart succeeds;
  - one deleted source and three later submissions: all three finish;
  - a 65 KiB text has the state `not_checked` with a reason;
  - the character tests of part C of the private note.
- `docker compose config --services` does not list `integrity-scorer`; with `--profile integrity` it does.
- `git diff origin/main -- ml/integrity/minhash.py` is empty, and pip-audit reports no high advisory.
- `gh pr view 48 --json state` shows `MERGED`.

## Do not

- Do not start the worker in `make m4`, on staging or by default before T-020.
- Do not raise the level of a signal to high. The study supports only medium.
- Do not compare across groups or search for paraphrase. T-118 and T-128 do that.
- Do not log or publish submitted text.
