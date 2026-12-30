# 2026-12-31 T-155 Skills for the remaining tools

Branch: `T-155-skills-for-remaining-tools`. Pull request: none yet. Author: Aitbek.

## Result

Each planned technology of the card has a row in [ai-tools.md](../../engineering/ai-tools.md) with the guidance to use, the version and the date. Eight rows name official documentation and the reason. ClickHouse and OpenFGA have a candidate that waits for the owner. The library did not change.

## Changes

- `documentation/engineering/ai-tools.md`: table "Guidance for the planned technologies"
- `tasks/cards/T-155-skills-for-remaining-tools.md`: the two candidates with commit, licence, size and findings, and the refused ones with the reason

## Decisions

- Official documentation goes before a weak skill. Refused: skills for one cloud or one service, short checklists, templates for old versions, and skills that load their guidance from the web as they run.
- `cloudflare-one` was read completely and refused, because only the parts on Tunnel and Access fit T-134.
- Both candidates should be cut before they are added. The Go page of the OpenFGA skill does not fit go-sdk 0.8.4. The card has the details.

## Checks

| Command | Result |
|---|---|
| `node scripts/ai/skills.mjs verify` | passed: 34 skills match the lock |
| `node scripts/ai/check.mjs` | passed |
| `curl` on the 34 links of the table and the card | all answered 200 |
| `node scripts/ai/skills.mjs list <tool>` | no skill for the tools of the card, so the table gives the reason. `mcp` finds only a skill on page loading, which is unrelated |
| Go page of the OpenFGA skill against `client.go` of go-sdk 0.8.4 | compared by reading, not compiled |

## Left open

- The owner says yes or no to `openfga` and to `clickhouse-best-practices`. After a yes: steps 3 and 4 of the card and the lock file.
- Versions and links have to be checked again when a card starts.
