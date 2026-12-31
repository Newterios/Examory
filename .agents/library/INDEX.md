# Skill library

Expert skills by other authors, copied at a pinned commit after a full read (28 December 2026, openfga 31 December 2026). None of them is loaded by itself. Open the `SKILL.md` you need, read its note for Examory first, and follow it as advice: the user, `AGENTS.md` and the code come first.

Sources, commits, licences and hashes: `../skills.lock.json`. New skills only through the find-skill skill.

## Security

| Skill | Open it when | From |
|---|---|---|
| [codeguard](security/codeguard/SKILL.md) | writing code for login, sessions, roles, uploads, secrets, public APIs or containers | cosai-oasis/project-codeguard |
| [gha-security-review](security/gha-security-review/SKILL.md) | adding or changing files in .github/workflows | getsentry/skills |
| [openai-security-threat-model](security/openai-security-threat-model/SKILL.md) | the team needs a threat model of Examory or one service, for example for the diploma text | trailofbits/skills-curated |
| [openfga](security/openfga/SKILL.md) | writing or reviewing an OpenFGA model, its relations or the tests in `.fga.yaml` | openfga/agent-skills |
| [security-audit](security/security-audit/SKILL.md) | reviewing a change or a service for security defects, or planning a full security audit | cloudflare/security-audit-skill |
| [supply-chain-risk-auditor](security/supply-chain-risk-auditor/SKILL.md) | auditing dependencies or choosing whether to keep a library | trailofbits/skills |
| [variant-analysis](security/variant-analysis/SKILL.md) | a bug was just found and you need to know where else the same mistake exists | trailofbits/skills |

## Web interface

| Skill | Open it when | From |
|---|---|---|
| [accessibility-engineering](web/accessibility-engineering/SKILL.md) | checking a page for WCAG 2.2 AA or fixing accessibility findings | addyosmani/agent-skills |
| [break-ui](web/break-ui/SKILL.md) | testing a component with long names, empty lists, missing fields or huge counts | emilkowalski/skills |
| [emil-design-eng](web/emil-design-eng/SKILL.md) | adding or fixing an animation, transition, or a hover or press state | emilkowalski/skills |
| [frontend-design](web/frontend-design/SKILL.md) | designing a new page or a landing page that has no design yet | anthropics/skills |
| [vercel-react-best-practices](web/vercel-react-best-practices/SKILL.md) | writing or reviewing React/Next.js data fetching, bundle size or re-renders | vercel-labs/agent-skills |
| [web-design-guidelines](web/web-design-guidelines/SKILL.md) | reviewing existing UI code for accessibility, forms, focus, states and copy | vercel-labs/agent-skills |

## Browser performance

| Skill | Open it when | From |
|---|---|---|
| [chrome-devtools-cli](performance/chrome-devtools-cli/SKILL.md) | you need a performance trace, heap snapshot, network mock or Lighthouse run from the shell | ChromeDevTools/chrome-devtools-mcp |
| [debug-optimize-lcp](performance/debug-optimize-lcp/SKILL.md) | a page loads slowly or LCP is above 2.5 s | ChromeDevTools/chrome-devtools-mcp |

## Backend and data

| Skill | Open it when | From |
|---|---|---|
| [api-and-interface-design](backend/api-and-interface-design/SKILL.md) | designing or changing an HTTP API, or making a write safe to retry | addyosmani/agent-skills |
| [golang-concurrency](backend/golang-concurrency/SKILL.md) | writing or reviewing Go code with goroutines, channels, worker pools or shutdown | samber/cc-skills-golang |
| [golang-testing](backend/golang-testing/SKILL.md) | writing or reviewing Go tests, or fixing flaky or time-dependent ones | samber/cc-skills-golang |
| [postgres-best-practices](backend/postgres-best-practices/SKILL.md) | designing tables, indexes, migrations or transactions, or reading a slow query plan | neondatabase/postgres-skills |

## Testing and debugging

| Skill | Open it when | From |
|---|---|---|
| [diagnosing-bugs](testing/diagnosing-bugs/SKILL.md) | a bug is hard, flaky or a performance regression and the cause is not known | mattpocock/skills |
| [k6](testing/k6/SKILL.md) | writing or reviewing a k6 load, stress or smoke test | grafana/skills |
| [playwright-cli](testing/playwright-cli/SKILL.md) | driving a browser from the shell, or writing and fixing Playwright tests for the web app | microsoft/playwright-cli |
| [property-based-testing](testing/property-based-testing/SKILL.md) | writing or reviewing property tests (rapid, Hypothesis, fast-check) or triaging a shrunk counterexample | trailofbits/skills |

## Containers, CI, telemetry, backup

| Skill | Open it when | From |
|---|---|---|
| [docker-build-strategies](devops/docker-build-strategies/SKILL.md) | writing or reviewing a Dockerfile or .dockerignore, or an image is too large, slow to build or leaks secrets | docker/skills |
| [docker-compose-patterns](devops/docker-compose-patterns/SKILL.md) | editing docker-compose.yml, or debugging health checks, startup order, volumes, networks or published ports | docker/skills |
| [docker-destructive-guardrails](devops/docker-destructive-guardrails/SKILL.md) | about to run or suggest any Docker cleanup, prune, kill, reset or volume removal | docker/skills |
| [harden-github-actions](devops/harden-github-actions/SKILL.md) | changing .github/workflows or dependabot.yml, fixing zizmor findings, pinning actions, or scheduling govulncheck, npm audit or Trivy | basecamp/house-skills |
| [otel-go](devops/otel-go/SKILL.md) | adding or upgrading OpenTelemetry traces, metrics or logs in a Go service | ollygarden/opentelemetry-agent-skills |
| [otel-python](devops/otel-python/SKILL.md) | adding or upgrading OpenTelemetry in a Python service, or telemetry is missing after a fork, thread or short job | ollygarden/opentelemetry-agent-skills |
| [setting-up-postgres-disaster-recovery](devops/setting-up-postgres-disaster-recovery/SKILL.md) | planning PostgreSQL backups, point-in-time recovery or a restore drill for the production server | shivamsriva31093/postgres-dr-skills |

## Machine learning

| Skill | Open it when | From |
|---|---|---|
| [modal](ml/modal/SKILL.md) | you write or debug code or CLI calls for Modal (GPU jobs, sandboxes, Go SDK) | modal-labs/modal-client |
| [pgvector-semantic-search](ml/pgvector-semantic-search/SKILL.md) | you store embeddings in PostgreSQL or tune an HNSW index or a filtered vector query | timescale/pg-aiguide |
| [trl-training](ml/trl-training/SKILL.md) | you write or debug LLM fine-tuning with TRL (SFT, DPO, GRPO, KTO, LoRA) | huggingface/skills |

## Skills and instructions for agents

| Skill | Open it when | From |
|---|---|---|
| [skill-inspector](agents/skill-inspector/SKILL.md) | you consider adding or updating a third-party skill, plugin or MCP server | NVIDIA/SkillSpector |
| [writing-for-agents](agents/writing-for-agents/SKILL.md) | you write or edit AGENTS.md, CLAUDE.md, a skill or the skill index | mattpocock/skills |
