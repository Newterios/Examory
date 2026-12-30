# auth: sign-in, sessions, accounts, groups

Read this when you work on login, tokens, user accounts or student groups.

| | |
|---|---|
| Status | in open pull request #31; login limits for a campus network in #69; not on main |
| Owner | Aitbek |
| Code | `services/auth`, gateway prefix `/api/auth` |
| Data | PostgreSQL database `auth`; refresh sessions, lockout and rate counters in Redis |

There is no registration. An administrator creates every account. The first administrator comes from two environment variables.

## Endpoints

| Method and path | Role | Result |
|---|---|---|
| POST `/v1/auth/login` | public | access token in the body, refresh token in a cookie |
| POST `/v1/auth/refresh` | refresh cookie | new access token, new cookie |
| POST `/v1/auth/logout` | refresh cookie | ends the session, 204 |
| GET `/.well-known/jwks.json` | public | public keys for other services |
| GET `/v1/me` | any signed-in user | own account |
| POST, GET `/v1/users` | admin | create an account, list accounts |
| GET, PATCH `/v1/users/{id}` | admin | read, change role or status |
| POST, GET `/v1/groups` | admin | create a group, list groups |
| GET `/v1/groups/{id}` | admin | group with members |
| PUT, DELETE `/v1/groups/{id}/members/{userId}` | admin | add or move a student, remove a student |
| GET `/healthz`, `/readyz` | internal | not available through the gateway |

## Tokens and sessions

- Access token: JWT with Ed25519, 10 minutes, with `sub`, one `role` and one `group_id`. The client sees a new role or group after the next refresh.
- Refresh token: 256 random bits, only its SHA-256 digest is stored. It changes on every use. A second use of an old one ends the whole session.
- Cookie: `HttpOnly`, `Secure`, `SameSite=Strict`, limited to the auth path.
- Passwords: Argon2id. After 5 wrong passwords an account waits 30 s, then twice as long each time, up to 15 minutes.

## Tables

| Table | Content |
|---|---|
| `users` | email, display name, one role (`student`, `teacher`, `admin`, `system`), status, password hash |
| `groups` | name, optional course id |
| `group_members` | one group per student; a trigger accepts students only |
| `audit_log` | actor, action, target, result; update and delete are blocked by a trigger |
| `outbox` | from the [platform](platform.md) kit |

## Events

Publishes on `lms.users`: `user.created`, `user.logged_in`, `user.logged_out`, `group.updated`. Consumes nothing.

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `AUTH_JWT_SIGNING_KEY` | none | required unless `AUTH_DEV_MODE=true`; without it every restart ends all tokens |
| `AUTH_ACCESS_TTL`, `AUTH_REFRESH_TTL`, `AUTH_SESSION_MAX_AGE` | 10 min, 7 days, 30 days | lifetimes |
| `AUTH_CORS_ORIGINS` | none | allowed origins of cookie routes |
| `AUTH_TRUSTED_PROXIES` | none | proxies whose client address is believed |
| `AUTH_LOGIN_FAILURES_PER_IP` (#69) | 10 per minute | only failed logins count |
| `AUTH_CAMPUS_CIDRS`, `AUTH_CAMPUS_LOGIN_FAILURES` (#69) | none, 100 per minute | shared addresses of the university |

Without #69 an address may send 20 logins in 5 minutes, which blocks a class behind one address.

## Known defects

- Any database error during a refresh ends the session, so a short outage signs students out.
- Two browser tabs that refresh with the same cookie end the session: there is no grace period.
- The variables of #69 are read by the service but not passed in `docker-compose.yml`.
- One role and one group per person. The university needs several.
- An administrator cannot unlock an account.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek).

## In the target (planned)

Keycloak takes over sign-in, passkeys, step-up and OAuth clients as the service `identity`. Until that move is finished `auth` stays. Then its accounts, roles and groups become the module `people` of `core`, with several roles and memberships that have a period of validity. See [planned-services.md](planned-services.md), [ADR-005](../decisions/ADR-005-identity.md) and [access.md](../../security/access.md).
