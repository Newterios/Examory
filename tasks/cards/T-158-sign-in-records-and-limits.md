# T-158 Sign-in follows written rules for records, sessions and keys

Owner: Aitbek. Phase: 1. Depends on: T-008. Size: M.

## Goal

The service `auth` and the shared token check follow the rules for records, sessions and keys that their READMEs state. The rules hold until T-036, T-037 and T-038 replace the service. Each of them keeps the tests of the rules it takes over.

## Read

- `documentation/security/private/T-158.md` (local file, ask Aitbek when it is missing)
- `documentation/security/invariants.md`: only INV-26, INV-28 and INV-31
- `services/auth/README.md`, `services/platform/README.md`
- `documentation/architecture/services/auth.md`

## Do

1. Follow parts A to D of the private note, one commit for each part. Write the test first.
2. The README of `auth` lists which actions are recorded, which are not, and why. Every limit in the README of a service has its value, reason and measurement.
3. Check the other services on `main` against the same rules. Changes in other services that the private note names belong to this card. Everything else gets a card of its own.
4. Bring both READMEs, `documentation/architecture/services/auth.md` and the row of INV-31 in line with the code.

## Done when

- Test: every action that `services/auth/README.md` lists as recorded leaves its audit record with actor, action, target and result, also when it is refused.
- Test: the limits in `services/auth/README.md` hold, and a client that refreshes in turn from two tabs for one day of test clock is never refused.
- Test with a fake clock: rotation and withdrawal of a signing key follow the times in `services/platform/README.md`.
- The tests of the private note pass in CI. Their names state the rule that holds.
- The tests of T-006 for refresh, reuse detection and keys pass with the same expectations.
- `make check` and `make infra && make integration` pass.

## Do not

- No new sign-in methods and no wider role model: T-036 and T-037.
- No shared audit store: T-142.
- Do not change the login limits of T-008.
- Commits, test names and the pull request name the rule and nothing else.
