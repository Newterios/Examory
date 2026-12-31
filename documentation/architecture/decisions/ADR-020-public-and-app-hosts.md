# ADR-020: Public and application hosts

Read this when you add a host name, a public page, a cache rule or an edge setting.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Open pull requests #63 to #66 contain one web application and no public site.

## Context

The project wants to be found by search engines and AI assistants. Student pages must never be cached or indexed. These needs conflict: a public page should be static and stored at the edge, while the strict script policy of the application needs a new value for every request and [does not work with partial prerendering](https://nextjs.org/docs/app/guides/content-security-policy).

## Decision

| Host | Content | Cache and index |
|---|---|---|
| public site | static pages in Kazakh, Russian and English | cached at the edge, indexed |
| application | everything after sign-in | never cached, `noindex` |
| MCP | the two MCP servers | never cached |
| webhooks | calls from Telegram | never cached |
| files, on a separate domain | uploaded files | private files are not cached at the edge |
| admin | consoles for operators | closed, second sign-in |
| campus | the exam path when the edge is down | reachable from the campus network only |

- The gateway has its own list of allowed routes for each host.
- The application sends `X-Robots-Tag: noindex` and is not blocked in `robots.txt`, because a blocked crawler never reads the tag.
- Limits for signed-in users count the user, since a whole campus can share one address.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| One application for both | One script policy and one cache rule for opposite needs |
| Public site on the same host under a path | A mistake in a cache rule could store a private page |
| Uploaded files on the application host | A harmful file would run beside the session |
| Challenge pages for bots on all hosts | Would stop MCP clients and Telegram |
| A Worker at the edge that checks tokens | One more part that can stop an exam. The origin checks tokens anyway. Add it only after a measured flood |

## Consequences

- Two web builds share design tokens and texts, and each needs its own tests.
- More host names, certificates and rules. They are kept as code and reviewed.
- Separate hosts do not protect grades by themselves, because an MCP server calls services inside the network. Token audiences do that (ADR-012).
- The campus host can reveal the address of the origin. It stays out of public DNS where the campus network allows it.
- The legal question about decrypted traffic at Cloudflare (ADR-003) decides when the application may use the edge at all.

## When to revisit

After the legal answer, or when the university gives its own domain and network rules.

Related: [edge.md](../../operations/edge.md), [visibility.md](../../web/visibility.md), [web/architecture.md](../../web/architecture.md).
