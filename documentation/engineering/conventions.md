# Code conventions

Read this when you write or review code in Go, Python or TypeScript and want the pattern this project already uses. References point to files of open pull requests until they are merged, because `main` has no service code yet. Without a number a file is in #31. Commands: [commands.md](commands.md). Tests: [testing.md](testing.md).

## For all languages

| Topic | Rule |
|---|---|
| Ids | UUIDv7 for new objects and events. The time inside `event_id` equals `occurred_at` |
| Derived ids | UUIDv5 from model version and target for `risk_id`, so a second run creates no second signal |
| Time | UTC with milliseconds in data, `Asia/Almaty` with a visible zone on screens. The server clock decides |
| Events | name `noun.verb`, for example `quiz.submitted`. New optional field: same version. Anything else: version + 1. One JSON Schema per event |
| Errors over HTTP | RFC 9457, `application/problem+json`, stable `code` in `snake_case`, text without internals |
| Objects of other people | answer 404, the same as a missing object |
| Repeats | an action that creates or finishes something takes `Idempotency-Key`. A change of something that others can change takes `If-Match` |
| Lists | `limit` from 1 to 100 and a `cursor`, answer `{items, next_cursor}` |
| Missing data | null, zero and "not reported" are three different states |
| Logs | JSON, ids and codes only. No answers, tokens, names, e-mail, query strings |
| Comments | say why. The code says what |

## Go

Layout of a service, reference `services/quizzes`:

| Folder | Contains | May import |
|---|---|---|
| `cmd/<name>/main.go` | reads configuration, connects parts, starts and stops them, `healthcheck` command | everything |
| `internal/domain` | entities, rules, errors, no I/O | standard library |
| `internal/app` | use cases and ports, in-memory fakes in `apptest` | domain, platform |
| `internal/adapters/http`, `postgres`, `redis` | routes, SQL, mapping of errors | app, domain, platform |
| `integration/` | tests on real servers, build tag `integration` | everything |

`event-collector` (#49), `files` (#58), `assignments` (#59) and `notifications` (#54) use one flat package. New code follows `quizzes`. In the planned `core` each module has the same four layers under `services/core/internal/<module>`.

| Need | Pattern | Reference |
|---|---|---|
| Configuration | `config.New`, typed getters with a service prefix, all errors reported together at start, secrets through `Secret` | `services/grading/cmd/grading/main.go`, `services/platform/config/config.go` |
| Start and stop | `signal.NotifyContext`, relay and consumer in goroutines, `httpx.Serve`, then wait for them | `services/grading/cmd/grading/main.go` |
| HTTP | `httpx.NewEngine`, `RegisterHealth`, `BindJSON` with a size limit, `PathID`, `Page` | `services/platform/httpx/` |
| Domain errors | type `Error` with kind, code, message and fields. The handler maps the kind to a status in one function `fail` | `services/quizzes/internal/domain/errors.go`, `internal/adapters/http/handler.go` |
| Unknown errors | `httpx.Internal`: 500 for the client, detail in the log | `services/platform/httpx/problem.go` |
| Access | `Authenticate`, `RequireRoles`, then a check of the object. User and group come from the token | `loadOwn` in `services/quizzes/internal/app/service.go` |
| Course membership | `courseaccess`, asked before a transaction opens. An error means 503, never permission | #50, #70: `services/platform/courseaccess/client.go` |
| State and event | one transaction, lock the row, `outbox.Enqueue` | `finalize` in `services/quizzes/internal/app/service.go` |
| Consumer | `platform/consumer`, effect and `processed_events` in one transaction. `ErrPermanent` only for an event that can never succeed. The `Rejected` hook stores it | `services/grading/cmd/grading/main.go` |
| Optimistic lock | `ETag` on read, `If-Match` on write | `Review` in `services/grading/internal/app/service.go` |
| Append-only data | `CHECK`, unique keys and triggers repeat the domain rule | `services/grading/internal/adapters/postgres/migrations/0001_init.sql` |
| Limits | one per address, one per user, `ratelimit.Fallback` keeps them alive without Redis | `services/quizzes/internal/adapters/http/handler.go` |
| Time in tests | `clock.Clock`, `clock.NewFake` | `services/platform/clock/clock.go` |
| Database in tests | `testpg.New(t)` gives each test its own database | `services/platform/testpg/testpg.go` |

Rules that came out of the reviews:

- Take the arrival time of a request at the start of the handler, before locks and calls.
- Never keep a transaction or row lock open during a call to another service or to storage.
- Inside `InTx` use only the `Tx`. A second connection from the pool can block all requests.
- A temporary database error is retried. It is never turned into a final result.
- An applied migration is never edited. A change is the next number.
- Every service reads its variables through `config`. `courseaccess.FromEnv` still reads them directly and is to be changed.

Names: packages are short nouns, exported types have a doc comment, tables are plural `snake_case`, the database role is `<service>_svc`, environment variables start with the service name.

A new service also needs a Compose block with the `x-hardened` anchor, a database and role in `deploy/postgres/init-databases.sh`, secrets in both lists of `scripts/dev-env.sh` and in `.env.example`, its module in `GO_MODULES`, and a gateway route that exposes only `/v1`. Before that check in [overview.md](../architecture/overview.md) that it should be a service and not a module of `core`.

## Python

| Need | Pattern | Reference |
|---|---|---|
| Frozen code | import `ml/anomaly` unchanged and wrap it, a parity test shows equal scores | `ml/service/scoring.py` |
| Model file | SHA-256 is checked before loading, library versions equal those of training | `ml/service/artifact.py` |
| Threshold | `choose_threshold` on validation only, ties are not split | `ml/anomaly/train.py` (main) |
| Split | whole groups or connected components, never rows | `ml/anomaly/split.py` (main), #38: `ml/integrity/code/prepare_data.py` |
| Intervals | bootstrap over groups, report how many draws were defined | `ml/integrity/evaluate.py` (main) |
| External data | pinned by address, revision and SHA-256, written to a temporary file and then renamed | #38: `ml/integrity/code/prepare_data.py`, #44: `ml/integrity/ai_text/download.py` |
| Report | the script writes it, includes input digests, stops when a digest differs | #47: `ml/experiments/behavior/study.py` |
| Service state | own database, outbox, advisory lock around table creation | `ml/service/store.py` |
| Public state | closed list of states and reasons | #40: `ml/service/monitoring.py` |
| Logs | `JsonFormatter`, no payloads | `ml/service/__main__.py` |
| Not enough data | abstain with a reason | `ml/integrity/minhash.py` (main) |

- Type hints on public functions, `Protocol` for a store so that tests use a fake, `argparse` for scripts, modules started with `python -m`.
- Lint is `ruff` with its default rules. There is no configuration file.
- Tests use `unittest` and live in `ml/tests` or `ml/service/tests`. CI does not run tests from other folders.
- Text evidence uses half-open offsets in Unicode code points of the original text.
- Dependencies are pinned exactly. The first four of `ml/service/requirements.txt` equal `ml/requirements.txt`.

## TypeScript, web client

References are files of #66, the top of the web stack.

| Need | Pattern | Reference |
|---|---|---|
| API function | takes the fetcher as first argument, reads no global state | `web/src/lib/quizzes/api.ts` |
| Error | typed error with status, `code` and detail. The `code` is mapped to a text for people | `web/src/lib/grading/api.ts` |
| Token | access token only in memory, refresh token only in the HttpOnly cookie. Both leave the browser with the planned BFF | `web/src/lib/auth/context.tsx` |
| Idempotency | one key per action, the same on retry, a new one when the content changes | `web/src/components/grading/RiskReviewDetail.tsx` |
| Saving answers | one queue and one sequence number per question | `web/src/components/quizzes/QuizRunner.tsx` |
| Dates | `formatAlmatyDateTime` | `web/src/lib/quizzes/format.ts` |
| Colours | names from `globals.css`, no raw values in components | `web/src/app/globals.css` |
| Accessibility test | `expectNoA11yViolations`. Contrast is checked separately | `web/src/test/a11y.ts` |

- `strict` is on. Import with `@/`. Components are `PascalCase.tsx`, other files `camelCase.ts`, tests in `__tests__` beside the code.
- Every risk screen shows the notice of the server and says that the decision changes no grade.
- Structure, state and texts: [architecture.md](../web/architecture.md). Look: [design.md](../web/design.md).

## TypeScript, analytics

References are files of #68. The service moves from MongoDB to ClickHouse later, the patterns stay.

- Metric functions are pure and separate from storage (`analytics/src/metrics/engine.ts`). They return `insufficient_evidence` when data is missing.
- Input is checked with Zod schemas that follow the JSON Schemas (`analytics/src/contracts/events.ts`).
- The projection is applied first and is idempotent, the event is marked as processed after it (`analytics/src/consumer/processor.ts`).
- Learning support and integrity signals never share a type, a list or a colour.
