# Edge: Cloudflare, limits, direct path

Read this when you work on DNS, Cloudflare, gateway limits, or the way a browser reaches Examory. Everything here is planned unless a row says otherwise. Decisions: ADR 003 and 020 in [decisions](../architecture/decisions/README.md).

## Rules

1. Cloudflare is removable. It may refuse or cache a request. It never grants rights, and every service repeats its own checks.
2. Personal data does not depend on Cloudflare. Student work, certificates, grades and backups are stored in Kazakhstan ([Law 94-V, Article 12](https://old.adilet.zan.kz/rus/docs/Z1300000094)).
3. An exam continues when Cloudflare is down.

A proxying CDN decrypts traffic. Whether personal data may pass through it is a legal question under Article 16, and a lawyer of the university has to answer it. So the edge is built in two stages.

| Stage | Behind Cloudflare | Straight to the entry point in Kazakhstan |
|---|---|---|
| A, until the legal answer | public site, its files, staff access to staging | app, mcp, hooks, files. DDoS protection comes from the hosting provider |
| B, after a yes | also app, mcp, hooks | files, certificate upload, direct exam path |

## Hosts

| Host | Purpose | Cache | Entry |
|---|---|---|---|
| public site (apex) | landing, help, public catalogue | yes, static | open |
| app | LMS, `/api` on the same origin | never | session cookie; client token of `examoryctl` and the Mini App on `/api` |
| mcp | MCP servers for students and teachers | never | OAuth token of that client |
| hooks | Telegram webhook only | never | secret header, addresses [published by Telegram](https://core.telegram.org/bots/webhooks) |
| files, on a second registered domain | downloads, so an uploaded file never runs on the LMS origin | never for private files | short grant for one file |
| admin | consoles | never | Cloudflare Access and the login of the console |
| direct | exam path on campus | never | same login as app; the name is only in campus DNS |

Which hosts search engines may index is in [visibility.md](../web/visibility.md). Each host has its own list of allowed routes in the gateway. This list is a second line. The first line is the token: `integrity-review` and the write routes of `gradebook` accept only the web audience, and the MCP and bot containers have no network path to them, see [invariants.md](../security/invariants.md). CI replays every client token on every host.

## Path of a request

```mermaid
flowchart LR
  B[Browser] --> CF[Cloudflare]
  CF --> T[cloudflared, two copies]
  T --> G[Gateway]
  B -->|stage A, files, direct| L[Public listener in Kazakhstan]
  L --> G
  G -->|pages and their API calls| W[web]
  G -->|exam, client tokens| S[Services]
  W --> S
```

- In stage B the app host uses Cloudflare Tunnel with copies on two machines. It needs no open port. The direct listener is the one exception.
- The gateway takes the visitor address from `CF-Connecting-IP` only when the peer is cloudflared, and removes this header on the direct listener. The nginx file of #31 and #69 has no such setting yet.
- The gateway stands in front of `web` and sees the visitor address first. In #63 Next.js stands in front of the gateway, which shows one address for all users.
- cloudflared restarts close live streams. Clients reconnect with a random delay and continue from the last event id.

## Limits by user

A whole campus can share one public address, so a signed-in user is never counted by address.

| Request | Counted by | Where |
|---|---|---|
| With a valid token or session | user id, a separate small limit for open live streams | gateway and service |
| Token refresh | session family | gateway and service |
| Login | account together with address; only failures count | service |
| Without a token | address, in a bucket that never touches signed-in users | gateway |
| Exam questions and answers | user id only. No address rule at Cloudflare | exam service |
| Public pages, expensive anonymous paths | address, Cloudflare rule with a high threshold and a 10 second block | edge |

An account is slowed down, never closed for all unknown devices: otherwise one student could lock a classmate out before an exam. The second way in is a passkey or a one-time code from the invigilator.

Today: #31 limits by address and by user. #69 raises the address limits (login 10 requests/s with burst 300, quizzes 100/s with burst 300, 1,000 connections per address) and counts failed logins only. When Redis is down, limits continue in the memory of each copy. That fits the M4 demo. One thousand students who save every 10 seconds reach the quiz limit from one address (calculated).

A limited request gets 429, `application/problem+json`, code `rate_limited` and `Retry-After`. The body is the same from edge, gateway and service.

A Worker that checks our Ed25519 token at the edge is possible and is not part of the first version. It would sit in front of every exam request. It is added only after a measured flood shows the need. If it fails, requests pass, and the limits of the gateway still apply.

## Cloudflare settings

| Setting | Value | Reason |
|---|---|---|
| Managed WAF rules | on for the public site. For app in stage B after a test on staging | answers contain SQL, HTML and shell code. Pro has [no log-only action](https://developers.cloudflare.com/ruleset-engine/rules-language/actions/), so the test blocks on staging with a replayed set of answers |
| Exceptions | only the matching rule ids, only on answer, code and essay routes | the rest stays protected |
| Bot Fight Mode | off | it covers the whole domain and [cannot be skipped](https://developers.cloudflare.com/bots/get-started/bot-fight-mode/) for API, MCP or webhook |
| Super Bot Fight Mode, "definitely automated" | Allow, skipped on app, mcp, hooks | [recommended with Tunnel](https://developers.cloudflare.com/bots/get-started/super-bot-fight-mode/) |
| AI crawlers, Markdown for Agents, Crawler Hints | see [visibility.md](../web/visibility.md) | they concern only the public site |
| Page insight (Web Analytics) | public site only. Off for app, mcp, files, admin with the `disable_rum` rule | Cloudflare [adds a script to proxied pages by itself](https://developers.cloudflare.com/web-analytics/get-started/). It breaks a strict content security policy and sends page data of the LMS to a third party |
| Rocket Loader, e-mail obfuscation | off | they inject scripts |
| Cache rule | bypass for every host except the public site | a private answer never lands in a shared cache |
| 0-RTT | off on app and mcp | such requests can be replayed |
| Turnstile | after failed logins and on public forms | when it cannot load, the stricter gateway limit is used and login still works |
| DNSSEC, registrar | on, domain registered outside Cloudflare | a domain at Cloudflare Registrar cannot use other name servers |

Settings live in OpenTofu: the plan runs in CI, the lead applies it, a daily job reports manual changes. The deployment job of the public site purges changed pages and sends IndexNow.

## When Cloudflare fails

On 18 November 2025 its core traffic failed from 11:20 UTC, mostly recovered by 14:30, and [Turnstile and Access logins failed too](https://blog.cloudflare.com/18-november-2025-outage/). In stage A an outage affects only the public site.

For stage B:

- On campus the same app name resolves to the direct listener through campus DNS. The name stays equal, so stored answers and cookies keep working. The listener serves the complete exam client: login, resume, questions, save, submit.
- The exam service accepts the direct path only while the mode is `direct`. A staff member or an outside health check sets it, never the browser of a student. Integrity events take the same path.
- The gap is recorded as an interruption. It is never a risk signal, and buffered answer times are left out of timing features.
- Students outside campus get a time extension by the rule in [exams.md](../product/exams.md).
- Two named people can reach the origin without Cloudflare and switch the mode there.
- The direct listener has another address than the tunnel path. It is open to the campus network and a VPN only, so a public attack cannot use it to fill the uplink.
- The switch is rehearsed before each exam period: at most 2 minutes, zero lost answers (targets). Steps: [runbooks.md](runbooks.md).

## Cost

Prices were read on 28 December 2026. Buying anything needs the owner's yes.

| Item | Price | Needed |
|---|---|---|
| Free plan | $0, 5 custom rules, 1 rate rule | enough for the M4 demo |
| Pro plan, main zone | [$20 a month billed yearly, $25 monthly](https://www.cloudflare.com/plans/network-cdn.md) | from the public launch: managed WAF rules, 20 custom rules, Markdown for Agents |
| Business plan | $200 or $250 a month | when a whole university depends on it: uptime SLA, outside DNS |
| Access for staff | [free up to 50 users](https://www.cloudflare.com/plans/sase-zero-trust.md) | staging and consoles |
| Turnstile | [free, 20 widgets](https://developers.cloudflare.com/turnstile/plans/) | login, forms |
| R2, public material only | [$0.0185 per GB-month from 2027, 10 GB free, no egress fee](https://developers.cloudflare.com/r2/pricing/) | when public course files exist |
| Workers Paid | [from $5 a month](https://developers.cloudflare.com/workers/platform/pricing/) | only with the edge Worker |

Private files stay off the CDN also for a contract reason: the terms of the Free, Pro and Business plans limit large files outside the paid storage services. The proxy accepts [request bodies up to 100 MB](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/) on Free and Pro, so uploads go to storage directly, see [files.md](../architecture/files.md).

## Open questions

Legal answer on TLS at Cloudflare; the domain; public address ranges of the campus and whether it can give separate ones per building; whether the university can host the direct listener and change campus DNS.
