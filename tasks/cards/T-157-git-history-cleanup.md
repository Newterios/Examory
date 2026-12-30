# T-157 The git history is cleaned by the plan of T-003

Owner: Aitbek. Phase: 0. Depends on: T-003. Size: M.

## Goal

The history on GitHub no longer holds the old versions that T-003 removed from the files. Everybody works on a new clone, and no open work is lost.

## Read

- `documentation/security/private/T-003.md` (local file, ask Aitbek when it is missing): plan and list of paths
- `documentation/engineering/git.md`

## Do

The owner decided on 31 December 2026 to do this now and not after the open pull requests. A trial in a local copy passed on that day: every branch and tag gets new commit ids, the files of `main`, authors, dates and messages stay the same. The script lies beside the private note and is run again at the agreed moment.

1. Agree with Syrym and Yerdaulet on a moment without pushes. Everybody pushes the finished work first. Tell the supervisor that the tag `pre-defense-1` gets a new commit id with the same content except for the removed parts.
2. Run the script as a trial once more and show the owner the result.
3. The owner runs the push. Agents do not push to `main`, and this push replaces it.
4. Check that the open pull requests show the same changes as before.
5. Everybody makes a new clone and copies `documentation/security/private/` and `.env` files by hand. Old clones are deleted or never pushed from again.
6. The owner writes to GitHub Support as the plan says. Old versions stay reachable through old pull requests until then.
7. Correct commit ids in living documents with the id list of the script. The frozen results in `ml/experiments/` keep the old ids; write in `documentation/ml/results-today.md` how to translate them.

## Done when

- The checks of the private note find none of the listed versions in a new clone with all branches and tags. They find them on 31 December 2026.
- CI is green on the new `main`, and its files are the same as before the clean-up.
- Every member has confirmed the new clone, and GitHub Support has answered.

## Do not

- Do not apply the ruleset of T-002 (`.github/rulesets/main.json`) before the push: it refuses a force-push of `main` for everybody. Apply it after the clean-up.

- Do not rewrite or force-push anything without the owner's yes in the chat for this step.
- Do not describe in a commit, pull request or issue what is removed or where it was.
