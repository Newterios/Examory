# AI tools in this repository

Read this when you set up a tool, add a skill, look for guidance on a planned technology, or want more out of a subscription. Checked on 28 December 2026, the table of planned technologies on 31 December 2026.

## One source for every tool

| Tool | Instructions | Skills | What to do once |
|---|---|---|---|
| Claude Code | `CLAUDE.md`, which imports `AGENTS.md` | `.claude/skills`, a committed copy of `.agents/skills` | `node scripts/ai/setup.mjs` |
| Codex | `AGENTS.md` | `.agents/skills` | the same. Codex adds a co-author line when the ChatGPT account has it switched on; there is no local setting, the hook removes it |
| Antigravity, Gemini CLI | `AGENTS.md`; Gemini CLI through `.gemini/settings.json` | `.agents/skills` | the same. Personal Google accounts moved from Gemini CLI to Antigravity CLI (`agy`) on 18 June 2026 |
| Cursor (now Grok Build) | `AGENTS.md` | `.agents/skills` | the same; Settings, Source Control, Attribution: off |
| GitHub Copilot CLI | `AGENTS.md` | `.agents/skills` | the same; `.github/copilot/settings.json` turns the trailer off |
| OpenCode, Zed, Amp, Devin, Qwen Code, Kimi Code, Cline, Junie | `AGENTS.md` | `.agents/skills` | the same |
| Kiro | `AGENTS.md` | `.kiro/skills`; reads `.agents/skills` only in CLI 3.7.1 or later | copy the folder by hand |

After editing a skill run `node scripts/ai/skills.mjs sync`. Copies are used because Windows checks out symlinks as text files.

Rules for a part of the code live in `.claude/rules/`. They are plain Markdown; `AGENTS.md` tells every tool which one to read. Git hooks work for all tools: they remove attribution lines from commit messages even if a tool ignores its settings. Nothing checks the text of a pull request, so read it before it is opened.

## What is loaded when

| Always | On demand |
|---|---|
| `AGENTS.md` (about 90 lines), names and descriptions of the visible skills, the state block at session start | everything else: rules by path, skill bodies, `documentation/`, the skill library, task cards |

`node scripts/ai/check.mjs` fails when the always-loaded part grows over its limit. Prefer a correction in the right page to a new line in `AGENTS.md`.

## Claude Code with a Max plan

- Update first: `claude update`. Opus 5.6 and Sonnet 5.6 need 2.1.354 or later.
- Model and effort. The default effort of the newer models is medium. Use Opus at high for normal tasks, xhigh or Fable for architecture, security and hard bugs, Sonnet for texts, styles and simple edits. `ultracode` lets Claude run a whole workflow of agents; use it for audits, large research and big migrations. Fable has its own weekly limit.
- One task per session, then `/clear`. Long open sessions and pauses longer than the cache lifetime (one hour) cost most.
- `/goal` with the "Done when" list of the card keeps a long task going until it is met.
- `/code-review` before every pull request reads `REVIEW.md`. `/security-review` checks the pending change. `/code-review ultra` runs in the cloud; three runs are free once per account, later ones are paid.
- Language servers save reading: `claude plugin install gopls-lsp@claude-plugins-official --scope project`, the same for `typescript-lsp` and `pyright-lsp`. The servers themselves are installed separately.
- Worktrees run independent cards in parallel. `/usage` shows what consumed the limit, `/context` what fills the window, `/doctor` what to clean up.
- The plan also includes monthly API credits (100 dollars on Max, 200 on Ultra), claimed in claude.ai under Settings, Billing. They work for the API and the Agent SDK with an API key and can pay for the LLM features of Examory during development. They do not pay for interactive Claude Code. [Conditions](https://support.claude.com/en/articles/17154008)

## Code graph

[CodeGraph](https://github.com/colbymchenry/codegraph) keeps a local index: `codegraph init --yes --local-only`. It pays off from about 100 code files, which this repository reaches after pull request #31 is merged. It sends anonymous statistics unless you run `codegraph telemetry off`.

SpannerCG, announced by Google Cloud on 19 December 2026, is derived from CodeGraph and stores the same kind of graph in Spanner for many repositories and large teams. It needs a paid Spanner instance or a local Spanner container. In an [independent test](https://max.nardit.com/articles/spannercg-code-graph-claude-code-token-test) with 72 runs it saved tokens on one task of six and used more on the other five. For one repository and three people CodeGraph gives the same query without the database.

## Guidance for the planned technologies

None of these is built yet. The versions come from the task cards and [platform.md](../operations/platform.md). Check them again on the day of the work. Skills outside the library stay out until the owner says yes ([find-skill](../../.agents/skills/find-skill/SKILL.md)). What was read and why it was refused: [T-155](../../tasks/cards/T-155-skills-for-remaining-tools.md).

| Technology | Cards | Use | Version | Checked |
|---|---|---|---|---|
| Kubernetes, Helm | T-046, T-131, T-145 | documentation, because the vendor skills we found are written for one cloud: [Kubernetes 1.36](https://v1-36.docs.kubernetes.io/docs/home/), [Helm](https://helm.sh/docs/) | Kubernetes 1.36.8, Helm 4.3.3 | 31 Dec 2026 |
| Argo CD, Argo Rollouts | T-132 | documentation, because the Red Hat skill is for the OpenShift operator and its advice is wrong for a plain installation: [Argo CD 3.6](https://argo-cd.readthedocs.io/en/release-3.6/), [Rollouts 1.11.0](https://github.com/argoproj/argo-rollouts/tree/v1.11.0/docs) | Argo CD 3.6.7, Rollouts 1.11.0 | 31 Dec 2026 |
| Cloudflare | T-134, T-143, T-146 | documentation, because the vendor skills are about Workers and company networks, and we need the edge as OpenTofu code: [provider](https://github.com/cloudflare/terraform-provider-cloudflare/tree/v5.30.0/docs), [WAF](https://developers.cloudflare.com/waf/), [cache](https://developers.cloudflare.com/cache/), [Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/), [Access](https://developers.cloudflare.com/cloudflare-one/access-controls/). Our decisions: [edge.md](../operations/edge.md) | provider 5.30.0 | 31 Dec 2026 |
| Kafka | T-032, T-131 | documentation, because the Confluent skills are for its own products and for Java and Python, and we run Strimzi with a Go client: [Kafka 4.3](https://kafka.apache.org/43/), Strimzi 1.4.0 [deploying](https://strimzi.io/docs/operators/1.4.0/deploying) and [configuring](https://strimzi.io/docs/operators/1.4.0/configuring) | Kafka 4.3.2, Strimzi 1.4.0 | 31 Dec 2026 |
| ClickHouse | T-110 | documentation, because the vendor skill mostly repeats it and two of its rules do not fit us: [best practices](https://clickhouse.com/docs/best-practices), [Kafka Connect sink](https://clickhouse.com/docs/integrations/kafka/clickhouse-kafka-connect-sink) | 26.8 LTS | 31 Dec 2026 |
| Keycloak, OAuth 2, OpenID Connect | T-036, T-095 | documentation, because Keycloak publishes skills only for its own maintainers and the general ones are short checklists: [server administration](https://www.keycloak.org/docs/26.8.4/server_admin/), [token exchange](https://www.keycloak.org/securing-apps/token-exchange), [OAuth security, RFC 9700](https://www.rfc-editor.org/rfc/rfc9700.html), [OpenID Connect Core](https://openid.net/specs/openid-connect-core-1_0.html) | Keycloak 26.8.4 | 31 Dec 2026 |
| OpenFGA | T-040 | skill: [openfga](../../.agents/library/security/openfga/SKILL.md) for models and tests. For the rest [documentation](https://openfga.dev/docs), [consistency option](https://openfga.dev/docs/interacting/consistency), [Go SDK](https://pkg.go.dev/github.com/openfga/go-sdk@v0.8.4/client) | server 1.23.1 or newer | 31 Dec 2026 |
| Cedar | T-041 | documentation, because the only vendor skill is for an AWS product: [Cedar](https://docs.cedarpolicy.com/), [cedar-go](https://pkg.go.dev/github.com/cedar-policy/cedar-go@v1.9.5), [symbolic checks](https://github.com/cedar-policy/cedar/tree/main/cedar-policy-symcc) | cedar-go 1.9.5 | 31 Dec 2026 |
| MCP server | T-095, T-097, T-098 | documentation, because the Anthropic skills teach TypeScript and Python and load pages from the web as they run, and we build in Go: [specification](https://modelcontextprotocol.io/specification/2026-07-28), [authorization](https://modelcontextprotocol.io/specification/2026-07-28/basic/authorization), [security](https://modelcontextprotocol.io/docs/tutorials/security/security_best_practices), [Go SDK](https://github.com/modelcontextprotocol/go-sdk/tree/v1.9.1/docs) | revision 2026-07-28, go-sdk 1.9.1 | 31 Dec 2026 |
| Telegram bots and Mini Apps | T-101, T-103 | documentation, because we found no skill of Telegram or of the library, only copies of community texts: [Bot API](https://core.telegram.org/bots/api), [Mini Apps](https://core.telegram.org/bots/webapps), [Telegram Login](https://core.telegram.org/bots/telegram-login), [go-telegram/bot](https://pkg.go.dev/github.com/go-telegram/bot@v1.33.0) | go-telegram/bot 1.33.0 | 31 Dec 2026 |
| Search engines and AI search | T-146 | skill: [improve-search-visibility](../../.agents/skills/improve-search-visibility/SKILL.md), always listed | none | 31 Dec 2026 |

## Penetration tests

Claude refuses some offensive work on Pro and Max plans. The skills in `.agents/library/security/` are written for any tool. Scope and rules: [pentest.md](../security/pentest.md).
