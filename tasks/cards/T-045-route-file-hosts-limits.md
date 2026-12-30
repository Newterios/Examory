# T-045 One route file defines hosts, clients and limits of the gateway

Owner: Aitbek. Phase: 1. Depends on: T-023, T-026. Size: L. YouTrack: LMS-94.

## Goal

One file lists every route with its class, hosts, clients and limit, and the gateway settings for the laptop and the cluster are generated from it. A route that is not listed gives 404. A signed-in student is counted by person, so a campus behind one address can log in and take an exam, and one noisy client cannot stop it.

## Read

- `documentation/operations/edge.md` (hosts, limits by user, path of a request)
- `documentation/architecture/decisions/ADR-020-public-and-app-hosts.md`
- `gateway/nginx.conf`
- `services/platform/httpx/middleware.go`
- `services/auth/cmd/auth/main.go` (limits and campus settings)

## Do

1. Write `gateway/routes.yaml`. For each route: method, path pattern, service and port, class (`public_read`, `private_read`, `private_write`, `grade_affecting`, `grade_write`, `integrity`, `exam`, `telemetry`), hosts, channels, body size, limit, timeout, cache rule. Fill it from the gateway file and the registered routes of each service; every service of main must be complete, also `files`, `assignments`, `notifications`, `event-collector` and `web`.
2. Hosts: `public`, `app`, `mcp`, `hooks`, `files`, `admin`, `direct`. Names are settings, laptop values end in `.localhost`. Classes `grade_write` and `integrity` are only allowed on `app`. The generator refuses another combination.
3. Generator `gateway/cmd/gen` (Go). Output: one nginx server block per host, and Gateway API objects with the limit policies of Envoy Gateway under `deploy/gateway/`. Generated files are committed, and CI fails when a new run gives a diff.
4. Everything unlisted answers 404 with the present problem body, also `/healthz`, `/readyz`, `/metrics` and `/internal/`. The present file covers health routes only for three services.
5. On `app` the gateway stands in front of `web`: `/api/` and pages both enter here. No Next.js rewrite in front of the gateway in shared environments.
6. Real address. `set_real_ip_from` contains exactly the addresses of the trusted front proxy from a setting, empty by default. The header is `CF-Connecting-IP` for that peer only. The `direct` listener deletes all `CF-*` headers. The gateway overwrites `X-Forwarded-For` as today, and services trust only the gateway and `web`. IPv6 addresses are counted per /64 in nginx and in `ratelimit`.
7. Limits by person. nginx cannot verify a token, so it must not trust one for a bigger budget:
   - a request without a session or token counts in a small bucket by address, with a multiplier for campus networks;
   - a request with one counts in a high flood limit by address, and the service counts by person after the check (`httpx.BySubject`);
   - failed token checks count by address in the service, so invented tokens win nothing;
   - in the cluster Envoy Gateway verifies the token and counts by the claim.
8. Remove the fixed limits by address that stop a campus: quizzes 100 requests per second, auth and grading 50, 1,000 connections, and `*_RATE_LIMIT_PER_IP` in the services. Live streams get an own small limit per person and do not count in the connection limit.
9. Login, token refresh, telemetry, courses, notifications and files each get their own zone. Today several routes share the zone `auth_api`. Refresh counts by a hash of its cookie, login counts only failures, by account and address (T-036 builds the same rule for Keycloak).
10. Campus networks: list with range, label, valid from and to, multiplier. It changes limits only. It is no proof of who somebody is and no input for a signal.
11. A limited request gets 429, `application/problem+json`, code `rate_limited`, `Retry-After`. The same body from gateway and services.
12. Black-box suite `gateway/test`: read `routes.yaml`, call every route on every host with every kind of token that exists (client tokens come with T-039), compare with the expected status. It takes a base address, so T-046 runs it against the cluster gateway too.
13. Load script `tests/load/campus.js` for k6: 3,000 invented users from one address sign in and open a quiz within 60 seconds, while one client without a token sends as much as it can. 3,000 is the design target of the plan.
14. Write numbers and the formula into `gateway/README.md`, and correct `edge.md` where the build differs.

## Done when

- The suite calls every route on every host. `mcp` and `hooks` answer 404 for all `grade_write` and `integrity` routes, also with a teacher's and an administrator's token. Today one server block answers for all host names.
- A new route in a service without a row in `routes.yaml` makes CI red.
- In the load script no valid user gets 429 and the flooding client does. With the limits of today the quiz zone refuses a part of the users.
- Two clients behind a fake proxy container appear with two addresses in gateway and service logs. A forged `CF-Connecting-IP` and `X-Forwarded-For` from another peer change nothing.
- Filling the telemetry zone does not give 429 on login or refresh.
- Valkey stopped: limits continue in memory, nobody is signed out.
- The generated Envoy objects pass the schema check of their versions.

## Do not

- No Cloudflare account, DNS or tunnel change; that is T-134 and needs the owner's yes.
- No second place with rights: the gateway refuses early, each service still checks itself.
- No Envoy AdmissionControl on exam routes; it rejects by error rate and cannot tell an answer from other traffic.
- No campus address or real host name in the public repository.
