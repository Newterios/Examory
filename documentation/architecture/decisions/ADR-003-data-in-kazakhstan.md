# ADR-003: Data in Kazakhstan

Read this when you choose a host, a storage, an external service or a CDN rule, or send any data to a third party.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. The approved specification already assumes storage in Kazakhstan (section 6.1). No production host has been chosen.

## Context

Article 12 of [Law 94-V](https://old.adilet.zan.kz/rus/docs/Z1300000094) requires personal data to be stored in Kazakhstan. Article 16 limits transfer abroad. The specification asks for a separate institutional review of any transfer.

Cloudflare gives protection and caching. Its [R2 storage](https://developers.cloudflare.com/r2/reference/data-location/) and [Durable Objects](https://developers.cloudflare.com/durable-objects/reference/data-location/) offer jurisdictions for the EU, the United States and FedRAMP, none for Kazakhstan. On 18 November 2025 Cloudflare [failed worldwide](https://blog.cloudflare.com/18-november-2025-outage/) at 11:20 UTC; most traffic returned after 14:30 and everything worked at 17:06.

## Decision

- The system of record, its backups and all personal files stay in Kazakhstan.
- Cloudflare is an edge that can be removed. It may refuse or cache a request. It never decides rights and never holds the only copy of anything.
- Only public or salted data leaves. In practice this means public pages and course material, generated or public research data, and signed checkpoints of the ledger (ADR-022).
- Student work never goes to a foreign AI provider or GPU service (ADR-019).
- Medical certificates travel on a path that Cloudflare does not decrypt.
- Telegram and AI clients of a user are transfers abroad. They need a stored consent per channel and carry the least data possible (ADR-012, ADR-013).

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Workers, Durable Objects and R2 as the main platform | No Kazakhstan location, one supplier |
| A European or American cloud region | Conflicts with Article 12 |
| A backup site abroad | The rule covers backups too |
| No edge at all | Loses attack protection and caching of public pages |

## Consequences

- Fewer managed products are available, so the team operates more itself.
- A place with three independent failure domains is not confirmed. Research found one region of Yandex Cloud in Karaganda and two zones of VK Cloud; both need a written answer from the provider.
- Cloudflare ends TLS for proxied hosts, so personal traffic is readable there. Until a lawyer of the university has answered, only public pages go through it.
- A salted hash of personal data can still count as personal data, as EDPB guidance says for salted and keyed hashes. "Salted" is therefore no permission to export single records.
- This page is an engineering rule. It is no legal opinion.

## When to revisit

When the law changes, when the university gives a written legal opinion, or when a supplier opens a location in Kazakhstan with a contract for it.

Related: [privacy.md](../../security/privacy.md), [data.md](../data.md), [edge.md](../../operations/edge.md).
