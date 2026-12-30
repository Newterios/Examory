# AI tools in this repository

Read this when you set up a tool, add a skill, or want more out of a subscription. Checked on 28 December 2026.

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

## Penetration tests

Claude refuses some offensive work on Pro and Max plans. The skills in `.agents/library/security/` are written for any tool. Scope and rules: [pentest.md](../security/pentest.md).
