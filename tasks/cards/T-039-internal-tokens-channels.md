# T-039 Every service refuses MCP, CLI, bot and Mini App tokens until a route opts in

Owner: Aitbek. Phase: 1. Depends on: T-033, T-036. Size: L. YouTrack: LMS-87.

## Goal

Every internal request names the person, the client, the acting service and the one service it is meant for. All services refuse MCP, console, bot and Mini App tokens until a route is opened by name, and the routes for grades, attendance, attempts, signals and question banks can never be opened. Shared static passwords between services are gone.

## Read

- `documentation/architecture/decisions/ADR-012-delegated-access.md`
- `documentation/security/access.md` (clients, services, tokens)
- `documentation/security/invariants.md` (INV-18, INV-19, INV-26)
- `services/platform/authn/token.go`
- `services/platform/httpx/middleware.go`

## Do

1. Define the internal token in `services/platform/authn`: `sub` (person), `aud` (exactly one service), `azp` (client), `act.sub` (calling service), `channel`, `scope`, `grant_id`, `auth_time`, `acr`, `jti`, life at most 60 seconds (design value). Its `typ` differs from the present `at+jwt`, so a verifier of today refuses it.
2. Channels: `web`, `cli`, `mcp-student`, `mcp-teacher`, `telegram`, `miniapp`. The server derives the channel from the registered client. A value sent by a client is ignored.
3. `identity` issues it by token exchange (RFC 8693). Each client has a fixed list of allowed services and a ceiling of scopes, kept in `deploy/keycloak/`. Check in a test what Keycloak can put into `act`; if the standard exchange does not write it, add it with a mapper per client. Record the result in ADR-012.
4. The caller caches an exchanged token in memory per session or grant and service until shortly before its end, and equal parallel requests share one exchange. Without this every page load would call `identity` several times.
5. One scope list in one package, for example `schedule:read`, `course:read`, `grades:read:self`, `submission:draft`, `defence:write`, `config:read`, `config:draft`. No scope for grade writes, attendance writes, attempts, signals, question banks, certificates or approvals exists, and a test keeps these words out of the list.
6. Route declaration in `httpx`: each route is registered with its channels and scope. The default is `web` only. A second form marks a route as `web` for ever; opening it is a start-up error. Use it for: grade routes of `gradebook`, all routes of `integrity-review`, attempts and quiz editing in `quizzes`, account and role changes in `auth` (module `people` after T-037), and later attendance, certificates and approvals.
7. Move `core`, `quizzes`, `gradebook`, `integrity-review` (or `grading`, if T-035 is not merged), `files` and `event-collector` to it. When T-038 is merged, `web` exchanges the token of the session for one service before it forwards a request. Until then the setting of step 12 lets the present web token in.
8. Calls between services (`services/platform/courseaccess/client.go`, `services/assignments/internal/service/http.go`): replace `COURSES_INTERNAL_TOKEN` and `FILES_INTERNAL_TOKEN` by a token of the calling service (client credentials, one audience, 60 seconds). Each internal route names the services that may call it. Remove both variables from Compose, `scripts/dev-env.sh` and `.env.example`.
9. A received token is never passed on. A service that needs another service asks for its own token with the same person and itself as `act`.
10. A refusal is 403 `channel_not_allowed` or `scope_missing`, a wrong audience or type is 401. A refused call to a closed route writes an audit row with person, client, route and time.
11. Verification uses the local key set and goes on when `identity` is down. Keys rotate with an overlap; test a rotation.
12. Transition: a setting accepts the old web token for one release, is off in CI, and the start log says when it is on.
13. The words of the web channel limit software. They do not prove that a person is present. Write this sentence into the package comment; actions that need a person use step-up or a signature.

## Done when

- A generated test reads the registered routes of every service and calls each one with a valid token of every channel and all scopes. Only declared pairs succeed. Today no channel exists, so a second client could use every route.
- Grade writes, attempts, signals and question banks answer 401 or 403 for all channels except `web`, and each refusal has an audit row.
- A new route without a declaration fails the build, and trying to open a closed route stops the service at start.
- A token for `files` is refused by `core`, `quizzes` and `gradebook`, and the other way round.
- An expired token, a token of another issuer, the old type and a changed `azp` are refused.
- `grep -r "INTERNAL_TOKEN" docker-compose.yml scripts services` finds nothing.
- With `identity` stopped, requests with a cached or still valid token work, and new exchanges fail with 503 and `Retry-After`.
- 50 parallel page loads of one session cause at most one exchange per service.

## Do not

- No MCP server, CLI login or bot; that is T-095, T-099 and T-101.
- The token for a single attempt is T-048.
- No standing right for a time period instead of an approval.
- Do not make the check in the gateway the only one.
