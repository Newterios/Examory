# ADR-005: Identity

Read this when you change sign-in, tokens, accounts, roles or groups, or register a new client.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Open pull request #31 contains the service `auth` with passwords, refresh tokens, roles and groups; #69 changes its login limits.

## Context

The present `auth` serves one web client with one kind of token. The target needs passkeys, a fresh check before sensitive actions (step-up), and separate OAuth clients for MCP, the command line and the bot. A mistake in this code opens everything else.

## Decision

- Keycloak is the identity provider: passkeys, step-up, OAuth clients, sessions and sign-in audit. It runs as service `identity`.
- `auth` stays until the move is finished. Then its accounts, roles and groups become module `people` of `core`. Rights are decided there and in ADR-007, never by Keycloak roles alone.
- MCP clients are registered by us in advance. Client ID metadata documents and resource indicators are [experimental in Keycloak 26.8](https://www.keycloak.org/securing-apps/mcp-authz-server), so nothing may depend on them yet.
- The admin console has no public address. Critical fixes are installed within 48 hours (target).
- Other parts see only the OpenID Connect interface, so the provider can be replaced.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Grow `auth` into an OAuth server with the library zitadel/oidc | Consent, client documents, token families and exchange stay our own security code. Only the client side of the library is certified, and its server interface is marked experimental |
| ZITADEL server | An account takeover through passkey enrolment was [published on 9 December 2026](https://osv.dev/vulnerability/GHSA-45f2-5q3r-xgg6) |
| Ory Hydra | Sign-in, passkeys and recovery remain to be built; its [guide](https://www.ory.com/docs/guides/mcp/hydra-oauth-oss) says that version 26.2 has no resource indicators |
| Only the account of the university | No agreement exists. It can be added later as a source for Keycloak |

## Consequences

- One more Java service with a large attack surface. It needs an owner, updates and a tested restore.
- During the move two issuers exist. Services must accept both for a short time, with separate audiences.
- Keycloak can fail in the minute of an exam start. A student therefore signs in before the exam and holds a token for that one attempt (ADR-021).
- A lost passkey needs a recovery that a stolen password cannot use: another passkey or a check in person.
- Counting failures per account lets an attacker lock a victim. Limits must combine account and source.

## When to revisit

When Keycloak marks the two MCP features as stable, when the university offers single sign-on, or when a critical flaw stays open longer than the target above.

Related: [access.md](../../security/access.md), [agents-and-bots.md](../../product/agents-and-bots.md), [migration.md](../migration.md).
