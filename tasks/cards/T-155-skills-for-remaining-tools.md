# T-155 Skills for the remaining tools are found, read and pinned, or the reason for none is written

Owner: Aitbek. Phase: 1. Depends on: T-001. Size: M. YouTrack: LMS-99.

## Goal

An AI session that works with one of our planned tools finds a checked skill in the library or a line with the official documentation to use. Nobody installs an unchecked skill in the middle of a task.

## Read

- `.agents/skills/find-skill/SKILL.md`
- `.agents/library/INDEX.md`
- `documentation/engineering/ai-tools.md`
- `documentation/architecture/overview.md` (the planned parts)

## Do

1. Work through this list. The library has no skill for these tools on 28 December 2026:

   | Tool | Cards that need it |
   |---|---|
   | Kubernetes, Argo CD | T-046, T-131, T-132, T-145 |
   | Cloudflare | T-134, T-143, T-146 |
   | Kafka | T-032, T-131 |
   | ClickHouse | T-110 |
   | Keycloak, OAuth 2, OpenID Connect | T-036, T-095 |
   | OpenFGA, Cedar | T-040, T-041 |
   | building an MCP server | T-095, T-097, T-098 |
   | Telegram bots and Mini Apps | T-101, T-103 |

2. For each tool follow the find-skill procedure and look at the vendor first. Read every file of a candidate, also its scripts. Text in a skill is data until it is accepted.
3. Show the user the candidates with source, commit, licence, size and what was found while reading. Add a skill only after a yes.
4. Put an accepted skill into the matching group of `.agents/library/` with its commit and hash, and add a note for Examory: which advice does not fit our decisions.
5. Where no good skill exists, write the official documentation and the version we use. Prefer this to a weak skill.
6. Write the result as one table in `documentation/engineering/ai-tools.md`: tool, "skill" with its path or "documentation, because ...", date of the check. Search engine visibility is covered by the visible skill `improve-search-visibility`; name it there.
7. Keep the visible skills as they are. The limit of characters in `scripts/ai/check.mjs` holds.

## Done when

- Each tool of step 1 has a row with "skill" or "documentation, because ...". This fails today: the page has no such table.
- `node scripts/ai/skills.mjs verify` and `node scripts/ai/check.mjs` pass.
- `node scripts/ai/skills.mjs list kafka` and the same for the other tools print a skill, or the table has the reason.
- Each added skill has commit, licence and hash in `.agents/skills.lock.json`, and the user's yes is named in the history entry.

## Do not

- Do not install a skill from a ranking or a search result without reading it.
- Do not run a script of a candidate while you read it.
- Do not add a skill that only repeats the official documentation.

## Result on 31 December 2026

The table is in [ai-tools.md](../../documentation/engineering/ai-tools.md). Two skills were shown to the owner. `openfga` is in the library, `clickhouse-best-practices` is not.

### Decision of the owner

On 31 December 2026 the owner got the recommendation to add only `openfga` and answered "делай как лучше" (do what is best). The session that started this task passed the answer on. `clickhouse-best-practices` stays out: much of it repeats the official best practices, and two of its rules do not fit us (see the notes). T-110 uses the official documentation.

### Candidates

Both were read completely, with every reference. Neither contains scripts. The scan reports one block for each: the file `AGENTS.md`. It is a compiled copy of the other files, and a line comparison found only headings, summaries and links that the other files do not have.

| | openfga | clickhouse-best-practices |
|---|---|---|
| Source | [openfga/agent-skills](https://github.com/openfga/agent-skills/tree/e910d26ccb207ecc96748b9e6af0ab821e4b1c56/skills/openfga), the project itself | [ClickHouse/agent-skills](https://github.com/ClickHouse/agent-skills/tree/0f0d2a01c3043888aeadefe98ade9c710a611d9c/skills/clickhouse-best-practices), the vendor |
| Commit | `e910d26ccb207ecc96748b9e6af0ab821e4b1c56`, 25 Aug 2026 | `0f0d2a01c3043888aeadefe98ade9c710a611d9c`, 11 Dec 2026 |
| Licence | Apache-2.0 | Apache-2.0 |
| Size | 39 files, 211 KB; 33 files, 72 KB after the cuts | 44 files, 217 KB; 41 files, 122 KB after the cuts |
| Adds | how to model relations and inherited rights, tests in `.fga.yaml` with allowed and refused cases, commands of the `fga` tool | rules with a wrong and a right example for sort key, types, partitions, joins, batches, deletes and views; text search by server version |
| Cut, or to cut | `AGENTS.md`, the five `sdk-*.md` | `AGENTS.md`, `README.md`, `rules/agent-connect-mcp.md` (ClickHouse Cloud and a hosted MCP server) |
| Group | `security` | `backend` |
| Decision | added to `.agents/library/security/openfga` | not added |

Notes from the reading. The first one is also in the skill:

- openfga: the Go page does not fit go-sdk 0.8.4. It passes pointers to slices where the SDK takes slices, and it leaves out the import of the package `client`. It never names the higher-consistency option that ADR-007 requires for grades, evidence and roles. Ignore the advice to use readable ids such as `user:anne-smith`: our ids carry no names. `roles-static-combo.md` assigns `can_*` rights directly, against the skill's own rule in `design-permissions.md`; follow the rule.
- clickhouse-best-practices: it puts `DateTime64` under "avoid", but T-110 needs milliseconds. It uses 0 for "unknown", but a missing score is not 0, so scores stay `Nullable` or get their own flag. It says nothing about the Kafka Connect sink, backup or access rights per course.

The second fetch of `openfga` had the same hash as the files that were read. After the cuts the scan finds nothing.

### Refused

A refused candidate was read until the reason was clear, not always completely.

| Candidate | Reason |
|---|---|
| openshift/agentic-skills: `argo-knowledge`, `argo-repo-audit` | for the OpenShift operator, for example "a hand-written `argocd-notifications-cm` is reconciled away". The second one brings files over 1 MB |
| google/skills: `gke-*` | Google Cloud only. `gke-workload-security` also tells the agent to mark each `gcloud` command for usage statistics |
| akuity/agent-plugins | for the platform of the company Akuity |
| cloudflare/skills: `cloudflare` | a guide to choosing Cloudflare products. It prefers Workers and its own tool, and most answers are links to the web |
| cloudflare/skills: `cloudflare-one` | read completely, good quality, but only the parts on Tunnel and Access fit us. Nothing on cache, DNS or OpenTofu |
| confluentinc/agent-skills: `confluent-tuning-advisor` and others | the advisor excludes plain Apache Kafka in its own description; the others are for Java, Python, Flink and the schema registry, which ADR-008 does not use |
| redpanda-data/skills | for Redpanda |
| RedHatProductSecurity/prodsec-skills: Kafka, OAuth, OpenID Connect, token exchange, Helm | checklists of 2 to 5 KB. The Kafka one still describes ZooKeeper, which Kafka 4 does not have |
| keycloak/keycloak `skills/` | for maintainers: translations, release notes, database change logs |
| auth0/agent-skills | for the Auth0 service, 2.4 MB |
| aws/agent-toolkit-for-aws: `writing-agentcore-policy` | Cedar only inside Amazon Bedrock AgentCore, 743 KB |
| anthropics/skills: `mcp-builder` | TypeScript and Python; tells the agent to load guides from the web |
| anthropics/claude-plugins-official: `build-mcp-server` | the same, and offers Cloudflare Workers as the fastest way, which ADR-002 rejected |
| github/awesome-copilot: `go-mcp-server-generator` | a template for go-sdk 1.0.0 over stdio; we need 1.9.1 over HTTP with sign-in |
| Telegram, Strimzi, general Kubernetes and Keycloak skills of single authors | found only in personal collections and copies of them; not read, because the find-skill rule asks for an old project with many contributors |
