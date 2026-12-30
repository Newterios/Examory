# T-157 Later: the git history is cleaned by the plan of T-003

Owner: Aitbek. Phase: 0. Depends on: T-004, T-018, T-023, T-024, T-025, T-026, T-028, T-029. Size: M.

## Goal

The history on GitHub no longer holds the old versions that T-003 removed from the files. Everybody works on a new clone, and no open work is lost.

## Read

- `documentation/security/private/T-003.md` (local file, ask Aitbek when it is missing): plan and list of paths
- `documentation/engineering/git.md`

## Do

The owner decided on 31 December 2026 to do this later, after the open pull requests are merged or closed.

1. Check the start condition with `node scripts/ai/prs.mjs`. #39 and #45 belong to later phases: the owner decides whether they are closed and opened again after the clean-up.
2. Check the facts of the plan again: branches, tags, forks, releases, commit ids in documents.
3. Run the plan in a fresh copy and show the owner the result. Push nothing.
4. Agree with all members on a moment without pushes. Tell the supervisor before a submission tag changes.
5. Ask the owner for a yes for the push itself. Then follow the plan to its end, including the request to GitHub Support and new clones for everybody.

## Done when

- The checks of the private note find none of the listed versions in a new clone with all branches and tags. They find them today.
- CI is green on the new `main`, and its files are the same as before the clean-up.
- Every member has confirmed the new clone.

## Do not

- Do not rewrite or force-push anything without the owner's yes in the chat for this step.
- Do not describe in a commit, pull request or issue what is removed or where it was.
