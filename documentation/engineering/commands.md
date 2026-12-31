# Commands, ports, variables

Read this when you need to start, test or configure something. The commands were compared with the Makefile, Compose files, `package.json` files and READMEs of each branch on 28 December 2026. A command from an open pull request exists only on that branch until it is merged.

Put `node scripts/ai/quiet.mjs` in front of a noisy command. It prints failures and the end, the whole log stays in `.cache/logs`.

## What you need

| Tool | Version | For |
|---|---|---|
| Docker with Compose | current | the stack |
| Go | 1.26 for `services/` (toolchain 1.26.12 in `go.mod`), 1.23 or later for `sim/` | Go code |
| Python | 3.12 | `ml/` |
| Node.js | 24.15 or later in the 24 line. The packages of `web/` and `analytics/` need at least 22.24 in the 22 line | web, analytics, workspace scripts |
| `govulncheck` | `go install golang.org/x/vuln/cmd/govulncheck@latest` | `make vuln`, `make check` |

## On main today

There is no Makefile and no service code on `main`. It arrives with #31.

| Need | Command |
|---|---|
| Infrastructure only | `docker compose up -d` |
| Python dependencies | `python -m pip install -r ml/requirements.txt` |
| ML tests and lint, as in CI | `python -m unittest discover -s ml/tests -v`, `ruff check ml analytics` |
| Demo data and rule baseline | `python ml/datasets/generate_quiz_behavior.py --students 2000 --seed 42 --output ml/datasets/raw/quiz.csv`, then `python -m ml.anomaly.split`, `.train`, `.evaluate` with `--csv ml/datasets/raw/quiz.csv` |
| Build the simulator | `(cd sim && go build -o ../examory-sim ./cmd/examory-sim)` |
| Make and check a world | `./examory-sim generate --out-dir <new folder>`, `./examory-sim validate <folder>/bl.csv` |
| Simulator tests | `(cd sim && go vet ./... && go test -race ./...)` |

`ml/anomaly/` is frozen. Run it, do not edit it.

## Core stack, open pull request #31

| Need | Command |
|---|---|
| Create `.env`, or add missing keys to it | `make dev-env` |
| PostgreSQL, Redis, Kafka and their init jobs | `make infra` |
| Whole stack, gateway on 8000 | `make up`, stop with `make down` |
| M4 stack: secrets, model, images, research overlay | `make m4` |
| M4 scenario through the gateway | `make e2e` after `make m4` |
| Format, vet, race tests, known vulnerabilities | `make check`, or one of `make fmt vet test vuln` |
| Integration tests on real servers | `make infra && make integration` |
| One service | `cd services/quizzes && go test -race ./...` |
| Train the demo model and pin its SHA-256 | `make anomaly-model` |
| Copy event schemas into `grading` after a change | `make sync-schemas` |
| Scorer tests and Python lint | `make py-test`, `make py-lint` |

`make m4` switches the simulation clock on. Use `make up` for a stack without it, but run `make anomaly-model` once before.

After a merge of the core into another branch run `go mod tidy` in every module of that branch and then `make check`.

## Additions of other open pull requests

| Pull request | Command |
|---|---|
| #43, #50, #70 courses and access | `docker compose up -d --build --wait auth courses quizzes gateway`, tests in `services/courses` |
| #49 client events | `docker compose up -d --build event-collector`, tests in `services/event-collector` |
| #54 notifications | `docker compose up -d --build notifications`, tests in `services/notifications` |
| #71 Garage | `docker compose up -d --wait garage && docker compose run --rm --no-deps garage-init` |
| #58, #71 files | in `services/files`: `go test -race -count=1 -tags integration -run TestUploadsInPostgresAndObjectStorage ./internal/service`, needs `IT_PG_ADMIN_URL` and the `S3_*` variables |
| #59 assignments | in `services/assignments`: `go test -race -count=1 -tags integration ./internal/service`, needs `IT_PG_ADMIN_URL` |
| #40 scorer metrics | `docker compose exec -T anomaly-scorer python -c "from urllib.request import urlopen; print(urlopen('http://127.0.0.1:8081/metrics', timeout=5).read().decode())"` |
| #41 replay and load | `make replay-parity` and `make replay-load` with `REPLAY_WORLD`, `REPLAY_KEYS`, `REPLAY_OUT`. Needs a Linux Docker host with cgroup v2 |
| #53 quiz references | `docker compose run --rm --no-deps --entrypoint python anomaly-scorer -m ml.service.reference_worker worker` |

`make m4` does not start the services of #49, #54, #58 and #59. Start them by name.

## Web client, open pull requests #63 to #66

Start the core stack first, then in `web/`:

```bash
npm ci
echo 'EXAMORY_GATEWAY_URL=http://localhost:8000' > .env.local
npm run dev          # http://localhost:3000
```

The default in the branch is port 8080, which is Kafka UI. With `127.0.0.1` instead of `localhost` login answers 403.

| Need | Command |
|---|---|
| Tests | `npm test` (69 passed on #66 in the review) |
| Lint | `npm run lint` |
| Types | `npx next typegen && npx tsc --noEmit` |
| Production build | `npm run build && npm start`. The gateway address is fixed at build time |

## Analytics, open pull requests #67 and #68

In `analytics/`:

| Need | Command |
|---|---|
| Install and check | `npm ci`, then `npm run typecheck && npm run lint && npm test && npm run build` (17 tests passed on #68 in the review) |
| Run with `.env` | `cp .env.example .env && npx tsx --env-file=.env src/index.ts`. Plain `npm run dev` does not read `.env` |
| Look at the prototypes | `KAFKA_ENABLED=false npm run dev`, then `http://127.0.0.1:8090/prototypes/`. MongoDB must run |

There is no Makefile target, Compose service or CI job for `web/` and `analytics/` on any branch.

## Workspace scripts

| Need | Command |
|---|---|
| Once per clone | `node scripts/ai/setup.mjs` |
| Links, board, page rules | `node scripts/ai/check.mjs` |
| Open pull requests, merge simulation | `node scripts/ai/prs.mjs`, `node scripts/ai/prs.mjs --train` |
| Find a skill | `node scripts/ai/skills.mjs list <word>` |

## Ports on the laptop

| Port | What | From |
|---|---|---|
| 8000 | gateway: `/api/auth`, `/api/quizzes`, `/api/grading`, later `/api/courses`, `/api/files` | #31, #43, #58 |
| 8001 | `quizzes` directly, only with the research overlay | #31 |
| 3000 | web client | #63 |
| 8090 | analytics | #67 |
| 5432, 6379, 9092 | PostgreSQL, Redis, Kafka | main |
| 8080 | Kafka UI | main |
| 27017 | MongoDB, used only by analytics | main |
| 9000, 9001 | MinIO, removed by #71 | main |
| 3900 | Garage S3 | #71 |

Each service listens on 8080 inside the Compose network, the scorer has 8081 for health and metrics. From #31 on, all published ports are bound to 127.0.0.1.

## Variables

`make dev-env` writes every secret. Do not open or print `.env`. The full tables are in the README of each service.

| Prefix or name | Meaning |
|---|---|
| `<SERVICE>_DATABASE_URL`, `_REDIS_ADDR`, `_KAFKA_BROKERS`, `_JWKS_URL` | addresses, the service stops at start when a required one is missing |
| `<SERVICE>_TRUSTED_PROXIES`, `_CORS_ORIGINS`, `_LOG_LEVEL`, `_DEV_MODE` | `auth`, `quizzes`, `grading` |
| `<SERVICE>_RATE_LIMIT_PER_IP`, `_PER_SUBJECT` | `quizzes`, `grading`: 600 and 300 per minute by default, #69 raises the first |
| `AUTH_JWT_SIGNING_KEY`, `AUTH_JWT_EXTRA_PUBLIC_KEYS`, `AUTH_ACCESS_TTL` (10 min) | tokens |
| `AUTH_BOOTSTRAP_ADMIN_EMAIL`, `AUTH_BOOTSTRAP_ADMIN_PASSWORD` | first administrator |
| `AUTH_CAMPUS_CIDRS`, `AUTH_CAMPUS_LOGIN_FAILURES`, `AUTH_LOGIN_FAILURES_PER_IP` | #69: failed logins per address, passed by Compose from `.env` |
| `QUIZZES_SIM_CLOCK` | `disabled`, `enabled` only for replay |
| `ANOMALY_MODEL_PATH`, `ANOMALY_MODEL_SHA256`, `ANOMALY_LATENESS_SECONDS` | scorer |
| `COURSES_INTERNAL_URL`, `COURSES_INTERNAL_TOKEN`, `FILES_INTERNAL_TOKEN` | calls between services (#43, #58) |
| `S3_ENDPOINT`, `S3_PUBLIC_ENDPOINT`, `S3_ACCESS_KEY`, `S3_SECRET_KEY` | storage (#71) |
| `IT_PG_ADMIN_URL`, `IT_REDIS_ADDR`, `IT_REDIS_PASSWORD`, `IT_KAFKA_BROKERS` | integration tests, set by `make integration` |
| `E2E_GATEWAY_URL`, `E2E_QUIZZES_URL`, `E2E_ADMIN_EMAIL`, `E2E_ADMIN_PASSWORD` | scenario tests, set by `make e2e` |
