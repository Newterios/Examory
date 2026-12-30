# 2026-12-31 T-155 Skills for the remaining tools

Branch: `T-155-skills-for-remaining-tools`. Pull request: none yet. Author: Aitbek.

## Result

Each planned technology of the card has a row in [ai-tools.md](../../engineering/ai-tools.md) with the guidance to use, the version and the date. Nine rows name official documentation and the reason. For OpenFGA the library has a new skill, `openfga`. Search visibility points to the visible skill that already existed.

## Changes

- `.agents/library/security/openfga`, `.agents/skills.lock.json`, `.agents/library/INDEX.md`: the skill at commit `e910d26c`, without the compiled `AGENTS.md` and the SDK pages, with a note for Examory
- `documentation/engineering/ai-tools.md`: table "Guidance for the planned technologies"
- `tasks/cards/T-155-skills-for-remaining-tools.md`: the two candidates with commit, licence, size and findings, and the refused ones with the reason

## Decisions

- Official documentation goes before a weak skill. Refused: skills for one cloud or one service, short checklists, templates for old versions, and skills that load their guidance from the web as they run.
- `cloudflare-one` was read completely and refused, because only the parts on Tunnel and Access fit T-134.
- The owner's yes: on 31 December 2026 the owner got the recommendation to add only `openfga` and answered "делай как лучше" (do what is best). The session that started this task passed the answer on.
- `clickhouse-best-practices` stays out: much of it repeats the official documentation, and two of its rules do not fit us.
- The SDK pages of `openfga` were cut, because the Go page does not fit go-sdk 0.8.4. The card has the details.
- T-002 was merged into this branch, because it goes to `main` first.

## Checks

| Command | Result |
|---|---|
| `node scripts/ai/skills.mjs verify` | passed: 35 skills match the lock |
| `node scripts/ai/check.mjs` | passed |
| `curl` on every web link of `ai-tools.md`, the card and the skill | all answered 200 |
| `node scripts/ai/skills.mjs scan` on the cut `openfga` | no findings |
| `node scripts/ai/skills.mjs list <tool>` | `openfga` finds the new skill. For the other tools the table gives the reason. `mcp` finds only a skill on page loading, which is unrelated |
| Go page of the OpenFGA skill against `client.go` of go-sdk 0.8.4 | compared by reading, not compiled |

## Left open

- The lock file says `reviewed: 2026-12-30`, because the script writes the date in UTC.
- Versions and links have to be checked again when a card starts.
