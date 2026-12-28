# T-134 Cloudflare protects public traffic, private files and grades keep a path in Kazakhstan

Owner: Aitbek. Phase: 6. Depends on: T-045, T-047, T-132. Size: L. YouTrack: LMS-182.

## Goal

All edge settings are code with a plan in CI, staff tools need a second factor, private pages are never cached, and certificates, grades and private files never pass a proxy that decrypts them abroad.

## Read

- `documentation/operations/edge.md` (hosts, stages A and B, settings, limits)
- `documentation/architecture/decisions/ADR-020-public-and-app-hosts.md`
- `documentation/architecture/decisions/ADR-003-data-in-kazakhstan.md`
- `documentation/security/privacy.md` (what may leave Kazakhstan)
- `documentation/web/visibility.md` (crawler switches)
- `gateway/nginx.conf`

## Do

1. Read the answer of the university's lawyer from the file of T-047. Without a written yes build stage A only: the public site and staff access behind Cloudflare, everything else straight to the entry point in Kazakhstan. Stage B stays in code behind one variable that is off.
2. In both stages these stay off the proxy: certificate upload, the desk of the dean's office, gradebook, private files, the direct exam host of T-143. A test resolves each name and fails when it points to the proxy.
3. Write an OpenTofu module under `deploy/` for zone, DNS, DNSSEC, TLS, HSTS, cache, managed rules, rate rules, bot and AI settings. Researched versions: OpenTofu 1.13.13, provider 5.30.0. State is stored encrypted and outside the public repository.
4. Cache: bypass for every host except the public site. The origin sends `private, no-store` for signed-in answers and 404 for unknown paths.
5. Settings with a known reason: Bot Fight Mode off (it cannot be skipped per host), "definitely automated" on Allow because of the tunnel, Rocket Loader and e-mail obfuscation off, 0-RTT off on app and mcp, `disable_rum` for app, mcp, files and admin, all three AI policies written out for the public host.
6. Address rules at the edge only for public pages and expensive anonymous paths. No address block and no challenge page on sign-in refresh, exam, stream or `/api`, because a whole campus shares one address and a challenge answers an API call with HTML.
7. Managed rules have no documented log-only action on the Pro plan. Test them by blocking on staging with a replayed set of code answers and essays. Exceptions name single rule ids and only the answer, code and essay routes. T-140 extends this set.
8. Tunnel: two `cloudflared` copies on two machines, pinned by digest. Clients of live streams reconnect with a random delay after a restart of one copy.
9. Client address: the gateway trusts `CF-Connecting-IP` only from the tunnel network and removes it on every other listener. `/api` goes from the edge to the gateway directly and not through a Next.js rewrite.
10. Staff tools (Argo CD, Grafana, Kafka UI, Keycloak console, staging) sit behind Cloudflare Access with a second factor and keep their own login. They are also reachable by the emergency way of T-143.
11. CI runs `plan` on pull requests with a read-only token. The lead applies. A daily job reports drift. Tokens are separate for plan, apply and cache purge.
12. Write a list for the owner: account, plan, domain at a registrar outside Cloudflare, security keys for members, prices from the edge page.

## Done when

- The plan for an empty zone is valid in CI, and a pull request that changes a cache or rate rule shows its difference. This fails today: no edge code exists.
- Two signed-in test users request the same private paths, also with a file ending added, and neither gets the other's content or a cache hit.
- A port scan of our own hosts from outside finds only the named HTTPS listener in Kazakhstan. The tunnel hosts have no open port.
- A forged client address header is ignored on every listener, and two real client addresses appear as two in the gateway log.
- 1,000 synthetic signed-in users and one anonymous flood behind one address: no signed-in request gets 429 or a challenge.
- Restart of one tunnel copy during a k6 run loses no request beyond one retry.
- A manual change in the zone is reported within a day. The purge token cannot read or change DNS.
- No step that needs an account was done without the owner; open ones are listed.

## Do not

- Do not create accounts, buy a plan or a domain, or change DNS without the owner's yes.
- Do not add a Worker in front of the application. It needs a measured flood first.
- Do not send certificates, private files or grade publishing through the proxy, also not for a test with real people.
- Do not use an address as proof of identity or as a risk signal.
- Do not scan hosts that the team does not own.
