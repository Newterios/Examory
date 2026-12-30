# T-036 People sign in through Keycloak with passkeys and step-up

Owner: Aitbek. Phase: 1. Depends on: T-030. Size: L. YouTrack: LMS-85.

## Goal

People sign in through Keycloak, which runs as service `identity`. Staff use passkeys, a sensitive action asks for a fresh sign-in, and a lost key has a written way back. A stranger who types wrong passwords slows down only himself and cannot lock a student out before an exam. Requirements: FR-62, FR-65.

## Read

- `documentation/architecture/decisions/ADR-005-identity.md`
- `documentation/security/access.md` (step-up, tokens)
- `documentation/operations/edge.md` (limits for login)
- `documentation/architecture/services/auth.md`
- `services/auth/internal/password/argon2id.go`
- `services/platform/authn/token.go`

## Do

1. Add service `identity` to Compose: Keycloak 26.8.4 or the newest patch, pinned by digest, production mode, own database `identity` with the roles of T-030. Check the release notes and open advisories on the day.
2. Settings as code in `deploy/keycloak/`: one realm file or import set, applied by a one-shot job, safe to repeat. CI starts an empty Keycloak from it and compares the exported realm with the file, so a change by hand in the console is found. No secret and no real user in these files.
3. The administration console listens on its own port on 127.0.0.1 and has no route in the gateway.
4. Clients: `web` (confidential, authorization code with PKCE S256, exact redirect addresses) and one test client that exists only in the test realm. Clients for MCP, CLI and bot come with T-095, T-099 and T-101.
5. Import accounts from `auth.users`: id, e-mail, display name, status. The `sub` in new tokens must equal `users.id`, because attempts, grades and submissions store this id. If the import interface does not keep the id, carry it in a fixed attribute with a claim mapper and test it.
6. Passwords: the present hashes are Argon2id with 19 MiB, 2 iterations, parallelism 1. Test whether Keycloak accepts them with these parameters. If yes, import them and re-hash at login only upwards. If no, each person sets a new password through a one-time link. Never import a weaker form. Record the result in ADR-005.
7. Passkeys with user verification. Staff accounts must register two before staff functions work; students may. Define two levels for `acr`: normal and passkey. A service asks for the higher level with 401 `insufficient_user_authentication`, `acr_values` and `max_age` (RFC 9470). Add this answer to `services/platform/httpx`.
8. A new passkey of a staff member needs an existing passkey or a check in person by a second staff member. A password reset alone never gives a staff account a new passkey. The person gets a notice about every new key.
9. Wrong passwords. Keycloak's own protection counts per account only. Count failures by account together with the source address (IPv6 as /64), slow this pair down, and add a high limit per address with the campus allowance of `AUTH_CAMPUS_CIDRS`. The account is never closed for everybody. Choose between a small authenticator extension in `deploy/keycloak/` and a check in front of the login by which one passes the tests below, and write the choice down.
10. Second way in when the password path is slowed: a passkey, or a one-time code that a staff member issues in person, valid 10 minutes and once, with an audit record.
11. Services accept tokens of both issuers for a limited time: extend `authn.Verifier` to a list of issuer, key address and algorithm. `auth` goes on issuing until T-038 moves the web client. Role and group come from a claim that the import fills; T-037 replaces it.
12. Recovery runbook in `documentation/operations/runbooks.md`: lost key, lost both keys, stolen key, stolen password, Keycloak down before an exam. Name roles, never people.
13. Sessions survive a restart of `identity`. Test it, and test login with Valkey stopped.

## Done when

- A browser test with a virtual authenticator registers two passkeys for a staff account, signs in with one, removes it and signs in with the other. Today no passkey code exists.
- 20 wrong passwords for one account from address A, then the right password from address B works at once. No such test exists today.
- The login limits hold under parallel requests as well (test of the private note of T-008).
- A user imported from `auth` signs in, and the token carries the same id as before. A deactivated account cannot sign in.
- A test route that asks for `max_age=300` answers 401 with the RFC 9470 fields for an old session and 200 after the passkey.
- After a password reset the staff account has no new passkey and cannot pass the higher level.
- The realm check in CI is red after a manual change in the export.
- `make m4 && make e2e` passes with tokens of both issuers.

## Do not

- Do not switch the web client; that is T-038. Do not delete `auth`; that is T-037.
- Client ID metadata documents and resource indicators are experimental in 26.8. Nothing may depend on them.
- Rights are not decided by Keycloak roles.
- The key that signs grades is activated in T-043, never by sign-in alone.
