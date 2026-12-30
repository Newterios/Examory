# ADR-006: Web backend for frontend

Read this when you change the browser session, a call from a page to a service, or anything about cookies and tokens in the web client.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. In open pull requests #63 to #66 the page keeps the access token in memory, and the Next.js server only forwards its `/api` calls to the gateway.

## Context

A token in the page can be read by any script that runs there. Several tabs refresh it at the same time and disturb each other. A page also has to join data from several services, and today it shows ids where a person expects names.

[RFC 10017](https://www.rfc-editor.org/info/rfc10017) (August 2026) describes the backend-for-frontend pattern: tokens stay on the server and the browser holds only a session cookie.

## Decision

- The Next.js server is the backend for the browser.
- The browser holds one HttpOnly, Secure, SameSite cookie with an opaque value. No token reaches the page.
- Changing requests need a same-origin check and a CSRF header.
- The server calls each service with the identity of the user. The service decides the rights.
- MCP, CLI and bot do not use this backend. They use the public API with their own tokens (ADR-012).

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Access token in page memory, as in #63 | Readable by an injected script; breaks with several tabs |
| Token in browser storage | Easier to steal |
| Separate Go service as the backend | A web release could then not affect API calls, and exams would not depend on Node.js. It is one more service with the same tasks as the Next.js server. Kept as the first alternative |
| GraphQL gateway | A larger surface for access checks and no need seen |
| Cookie check in the gateway only | Cannot join data for a screen |

## Consequences

- Sign-out works at once for all tabs, because the session is on the server.
- The session store becomes important. Losing it signs everybody out, so it must survive a restart of the cache. RFC 10017 recommends server-side sessions only for small systems; we accept the shared store, because it allows sign-out at once.
- The web server holds the sessions of all users, teachers included. For that reason a session alone never publishes a grade: `gradebook` also needs the passkey signature (ADR-004).
- The exam path must keep working while the web server restarts. The exam client is therefore a separate static bundle that talks to `exam` directly with the attempt token. Details are in [web/architecture.md](../../web/architecture.md) and ADR-021.
- Services see the address of the web server. The gateway passes the client address on, and services trust it only from known peers.

## When to revisit

If a load test or an incident shows that Next.js holds up exam or grading requests. Then move those routes to a small Go backend, or give grading its own host.

Related: [web/architecture.md](../../web/architecture.md), [access.md](../../security/access.md).
