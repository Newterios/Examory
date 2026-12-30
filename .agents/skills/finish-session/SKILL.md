---
name: finish-session
description: Close or hand over a working session in Examory. Checks the work, updates the living documents, writes the session history, NOW.md and the board. Use before the final answer of any session that changed files, when a hook asks for a history entry, or when the user says "закончи", "сохрани итог", "запиши сводку".
---

# Finish a session

## 1. Prove the work

Run the checks of the parts you touched and keep the real results. Noisy commands go through `node scripts/ai/quiet.mjs <command>`: it prints failures and the end, the full log stays in `.cache/logs/`.

| Touched | Run |
|---|---|
| `services/**` | `make check`; with database, Kafka or Redis code also `make infra && make integration` |
| `ml/**` | `python -m unittest discover -s ml/tests`, and for the service `make py-test`; `ruff check ml` |
| `web/**` | in `web/`: `npm run lint`, `npm test`, `npm run build`, then look at the page in a browser |
| `analytics/**` | in `analytics/`: `npm run lint`, `npm test`, `npm run build` |
| `sim/**` | in `sim/`: `gofmt -l .` prints nothing, `go vet ./... && go test -race ./...` |
| contracts | the producer and every consumer of the event or endpoint |
| `documentation/`, `tasks/`, skills | `node scripts/ai/check.mjs` |

For a change that affects sign-in, permissions, grades, attendance, exams or files, ask a fresh reviewer (a subagent, or another tool) to compare the diff with the card and with `documentation/security/invariants.md`. Fix what is wrong, leave style alone.

A check that failed, was skipped or could not run is written down as exactly that.

## 2. Update what is no longer true

| Changed | Update |
|---|---|
| service, its API, tables or events | `documentation/architecture/services/<name>.md` |
| event or shared API | the change-contract skill |
| new service, store or queue | `documentation/architecture/overview.md`, `services/README.md` in the same folder |
| a decision that others must follow | new file in `documentation/architecture/decisions/` |
| permission, secret, personal data, exam rule | `documentation/security/` page that covers it |
| command, port, variable | `documentation/engineering/commands.md`, `.env.example` |
| a trap that cost time | `documentation/engineering/gotchas.md`, one line |

Correct the old text. Do not append "update:" paragraphs. Formal diploma documents in `docs/` change only when the card says so.

## 3. Write the history

- File `documentation/history/YYYY-MM/YYYY-MM-DD-T-NNN-slug.md` from `documentation/history/TEMPLATE.md`. The same task continued later: edit the same file.
- One line at the top of `documentation/history/INDEX.md`: `- YYYY-MM-DD [T-NNN title](YYYY-MM/file.md): result in one sentence`.
- `documentation/state/NOW.md`: change it only when what is true today has changed. Replace statements, keep the marked block under 40 lines, set the "Checked against" commit.
- `tasks/BOARD.md`: `review` when the branch is ready, `done` after the merge, `blocked` with the reason in the card.

No secrets, no personal data, no exploit details of an unfixed hole: those go to `documentation/security/private/`, which git ignores.

## 4. Hand over

`node scripts/ai/check.mjs` must pass. Commit with the task id. Pushing the branch is fine; a pull request, a merge or a deploy needs the user's yes each time.

Answer in Russian: what works now, how it was checked, what is left, which decisions you took yourself.
