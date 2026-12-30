# T-095 Two official MCP servers accept known AI clients through Keycloak

Owner: Aitbek. Phase: 4. Depends on: T-036, T-039, T-045. Size: L. YouTrack: LMS-147.

## Goal

`mcp-student` and `mcp-teacher` run on their own hosts and let a user sign in from Claude, Claude Code, ChatGPT or VS Code. They have one harmless tool each; the real tools come in T-097 and T-098. An administrator can stop all AI and console traffic with one switch. Requirements: FR-316 to FR-323.

## Read

- `documentation/product/agents-and-bots.md`
- `documentation/architecture/decisions/ADR-012-delegated-access.md`
- `documentation/architecture/decisions/ADR-005-identity.md`
- `documentation/security/access.md`
- `documentation/product/requirements/channels.md` (FR-316 to FR-323)

## Do

1. Create one Go module `services/mcp` with `cmd/mcp-student` and `cmd/mcp-teacher`, and packages `internal/base`, `internal/student`, `internal/teacher`. The student program must not import `internal/teacher`; an import test checks it.
2. Use the official SDK `github.com/modelcontextprotocol/go-sdk` (v1.9.1 on 28 Dec 2026, take the newest patch) with `StreamableHTTPHandler`, `Stateless: true` and JSON answers. Serve protocol revision 2026-07-28 and the older 2025-11-25 handshake on the same address, because some Claude connections still start with `initialize`.
3. Add both hosts to the route file of T-045: `POST /student` and `POST /teacher`, metadata at `/.well-known/oauth-protected-resource/student` and `/teacher` with exactly one entry in `authorization_servers`. No other service route is reachable on this host.
4. In the Keycloak settings that T-036 keeps as code, register clients in advance: one public client per pair of AI client and server, for example `claude-student` and `claude-teacher`. PKCE S256 is required, redirect addresses are exact, only the loopback clients (Claude Code, VS Code) may use a changing port. A fixed audience mapper gives the token one audience, so the experimental resource indicators are not needed. Dynamic registration and device code flow stay off, consent is required.
5. Take the callback addresses from the current documentation of each client and save them as test fixtures. Check that the client lets a user enter a client id. If one cannot, write that down and leave it out.
6. Check in this order: `Origin` and `Host`, signature, issuer, audience, type, expiry, client, scope. No token gives 401 with `resource_metadata` and the default scopes `schedule:read` and `course:read` (student) or `config:read` (teacher). A missing scope gives 403 `insufficient_scope`, and in the tool result `_meta` with `mcp/www_authenticate`, which ChatGPT needs.
7. Never forward the client token. Exchange it as built in T-039 for a token of 60 seconds for one service. Keep it in memory per grant and service until shortly before expiry, and merge equal parallel requests, so `identity` is not called for every tool call.
8. Refresh tokens rotate. Allow a short tested grace for two parallel refreshes or a lost answer, so a normal user is not signed out. Reuse after that ends the grant.
9. Write `services/mcp/tools.yaml`: for each tool the server, scope, risk (read, draft, booking), output fields, limits and the four hints (`readOnlyHint`, `destructiveHint`, `idempotentHint`, `openWorldHint`). A CI test compares it with the registered tools and their output schemas.
10. Shared rules in `internal/base`: 20 items by default and 50 at most, signed cursors bound to user, tool and filter, at most 40,000 characters per answer, stable error codes, lists with private cache scope.
11. Limits in Valkey count user, client and tool. In an announced exam window agent traffic is refused before any traffic of the web client (FR-323). No limit by address, because all customers of one AI provider share addresses.
12. Audit through `audit.recorded` on `lms.audit`: user id, client, tool, object ids, decision, trace id. No prompts, texts or names. Before a tool that changes state the server waits for the broker confirmation and refuses the call without it. Reads are recorded in the background.
13. Switch: an administrator route in module `people` turns the channels `mcp-student`, `mcp-teacher` and `cli` off or on, with a reason and an audit record. The shared check of T-039 reads a copy that is at most 10 seconds old. When the copy cannot be read, all clients except `web` are refused.
14. Containers run as non-root with a read-only file system. The network list allows only `identity`, the API of the owning services, Valkey and Kafka. No Internet, no database.
15. Register one read tool per server, `list_my_courses` (names and ids of the user's own courses), to prove the whole path. T-097 replaces the student one, T-098 keeps the teacher one.

## Done when

- The MCP conformance suite passes for both revisions in CI. Today no MCP server exists, so this fails.
- A tool or output field that is missing in `tools.yaml` fails CI, shown with a test-only tool.
- A token of `mcp-student`, `web`, `cli` or another issuer is refused by `mcp-teacher`, and the other way round.
- From inside the container a connection to PostgreSQL, `integrity-review` and an Internet address fails.
- After the switch both servers and `examoryctl` tokens are refused within 60 seconds (target) and the web client still works. With Valkey stopped, MCP calls are refused.
- Two parallel refreshes keep the user signed in. A reuse after the grace ends the grant.
- The checklist sign-in, wider scope, revoke, long answer is filled in for each of the four clients with date and version. A client that was not tried is marked "not run".

## Do not

- Do not build tools for submissions, defence or change sets here.
- Do not switch on client metadata documents or resource indicators in Keycloak while they are experimental.
- Do not add a tool, scope or route for grades, attendance, attempts, signals or question banks.
- Do not publish the servers in a registry or directory, and do not deploy without the owner's yes.
