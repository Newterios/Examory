# web: web client

Read this when you want to know what the present web client can do and which services it calls. How to build it is in [architecture.md](../../web/architecture.md).

| | |
|---|---|
| Status | in open pull requests #63 (sign-in), #64 (quiz), #65 (risk review), #66 (states and accessibility), each built on the one before; not on main |
| Owner | Syrym |
| Code | `web`, Next.js 16.5, React 19.3, Tailwind CSS |
| Data | none |

## Pages

| Route | For | Content | From |
|---|---|---|---|
| `/login` | everybody | sign-in form (or `"Cannot reach the server"` with Retry on bootstrap outage) | #63 |
| `/dashboard` | signed-in users | account, connection/sign-out retry banners; all assigned quizzes sorted open -> upcoming -> closed for students; link to the review for staff | #63 to #65 |
| `/quizzes/{quizId}` | student | availability window, server-authoritative start or resume | #64 |
| `/attempts/{attemptId}` | student | questions, server-synced timer, debounced saving, submit dialog with server-confirmed counts, result | #64 |
| `/risks` | teacher | signals with filters | #65 |
| `/risks/{riskId}` | teacher | explanation, evidence, confirm or dismiss | #65 |

There are no pages for courses, assignments, files, grades, notifications or administration.

## Services it calls

During local development, the Next.js server proxies `/api/*` to the gateway (`next.config.ts` rewrites). For shared environments, `web/Dockerfile` builds a standalone non-root container; routing `/api` straight to backend services and `/` to `web` in `gateway/nginx.conf` and `docker-compose.yml` waits on `T-008`.

| Prefix | Service | Used for |
|---|---|---|
| `/api/auth` | [auth](auth.md) | sign-in, refresh, sign-out |
| `/api/quizzes` | [quizzes](quizzes.md) | paginated list, start, display time, debounced answers, submit |
| `/api/grading` | [grading](grading.md) | signals and review |

The client neither publishes nor consumes events, and it does not call the [event-collector](event-collector.md).

## Session today

On branch `LMS-46-web-quiz-taking` (#64, including #63):
- The access token is kept strictly in React memory, never in browser storage or cross-tab messages. The refresh token is an `HttpOnly` cookie of `auth`.
- Proactive refresh runs 60 s before `expires_in` elapses (minimum 10 s). Refresh calls are deduplicated in-tab and serialized across tabs with `navigator.locks.request("examory-refresh", ...)` (falling back to single-tab deduplication with a `console.warn` when Web Locks are unavailable).
- Only a `401` from `/api/auth/v1/auth/refresh` ends a session. Network errors, `429` and `5xx` keep the signed-in user, retry with exponential backoff honouring `Retry-After`, and show a connection banner with Retry; initial bootstrap outages show `"Cannot reach the server"` with Retry instead of redirecting to `/login`.
- `fetchWithAuth()` allows at most one refresh per request and records a 5 s cooldown when a retried request is still `401` or refresh fails; `sessionEpochRef` drops stale in-flight refreshes across sign-in and sign-out.
- `applySession()` preserves the previous `user` object reference when `id`, `email`, `display_name`, `role`, `status` and `group_id` are unchanged.
- Sign-out clears the session only after `/api/auth/v1/auth/logout` responds `204` (or `401`); on failure the user stays signed in with an error and Retry. Confirmed sign-out broadcasts `{ type: "signed_out" }` (no tokens) over `BroadcastChannel("examory-auth")` so other tabs clear their in-memory session and navigate to `/login`.

## Quiz screen today

On branch `LMS-46-web-quiz-taking` (#64):
- Countdown anchors strictly to fresh server `remaining_ms` via monotonic `performance.now()` (immune to system clock jumps) and refreshes from the server on `visibilitychange`, `pageshow`, `focus`, and `online`; prop updates on the same `attempt.id` update `remaining_ms`.
- At zero the client asks the server first; if time remains it updates the timer and continues, otherwise it flushes pending answers, waits up to 1.5 s for running saves, and submits with a stable `Idempotency-Key`.
- Choices debounce for ~800 ms (`"Not saved yet"`) and flush immediately on question change, opening the submit dialog, `pagehide`/`visibilitychange` hidden, and deadline zero. The last selected checkbox on multi-select questions stays selected with an accessible hint.
- The submit dialog counts server-confirmed answers, flushes pending/retries failed saves on open, lists unconfirmed questions with jump links, and blocks submit until saved or `"Submit without these answers"` is checked. `AttemptResultView` names any unconfirmed questions instead of claiming all answers were recorded.
- Background reloads on `/dashboard`, `/quizzes/{quizId}`, and `/attempts/{attemptId}` depend on `user?.id` and `user?.role` and keep loaded content, active question, and unsaved answers on screen with an inline error banner and Retry.
- `/dashboard` loads all quiz pages via `listAllQuizzes()` (up to 20 pages / 1000 items, preserving partial items on error) and sorts open (newest first) -> upcoming -> closed.
- `QuizStartCard` keeps `Start attempt` active regardless of browser clock, maps `quiz_not_open` and `quiz_closed`, and resets `isStarting` in `finally`.

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `EXAMORY_GATEWAY_URL` | `http://localhost:8000` | gateway URL for `npm run dev` rewrites. Use `localhost` (not `127.0.0.1`): `auth` compares host names and answers `403 origin_forbidden` on mismatch |

## Known defects

- All requests still pass through the Next.js server in local dev; `gateway/nginx.conf` `location /` and the Compose `web` service wait on `T-008` so the gateway sees real client addresses in shared environments.
- `listQuizzes` on the server is still oldest-first without a `server_time` field, so the client fetches all pages and falls back to browser `Date.now()` for badge sorting when `server_time` is absent.
- Evidence from #42 and #48 is not shown correctly.
- The review pages also have a part for administrators, which the specification does not plan. T-011 removes it.
- Every page has the browser title of the sign-in page; some text and borders miss the contrast target.
- No CI job installs, checks or builds `web`.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek; `T-009.md` is not present locally).

## In the target (planned)

| Part | Rule |
|---|---|
| Session | the Next.js server is the backend for the browser; one `HttpOnly` session cookie, no token in the page, see [ADR-006](../decisions/ADR-006-web-bff.md) |
| Exam client | a separate static bundle that talks to `exam` directly; answers are first stored on the device, then sent; the screen says what is saved where, see [ADR-021](../decisions/ADR-021-exam-continuity.md) |
| Hosts | the application is closed to search engines and never cached; open pages are a separate site, see [ADR-020](../decisions/ADR-020-public-and-app-hosts.md) |
| Languages | Kazakh, Russian and English |
| Grades | publishing needs a passkey over the exact command, see [grade-ledger.md](../../security/grade-ledger.md) |
| Accessibility | WCAG 2.2 AA, checked in CI and by hand |

Design: [design.md](../../web/design.md). Search engines and link previews: [visibility.md](../../web/visibility.md).
