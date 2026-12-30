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
| `/dashboard` | signed-in users | account, connection/sign-out retry banners; quizzes for students; link to the review for staff | #63 to #65 |
| `/quizzes/{quizId}` | student | window, start or resume | #64 |
| `/attempts/{attemptId}` | student | questions, timer, saving, submit, result | #64 |
| `/risks` | teacher | signals with filters | #65 |
| `/risks/{riskId}` | teacher | explanation, evidence, confirm or dismiss | #65 |

There are no pages for courses, assignments, files, grades, notifications or administration.

## Services it calls

During local development, the Next.js server proxies `/api/*` to the gateway (`next.config.ts` rewrites). For shared environments, `web/Dockerfile` builds a standalone non-root container; routing `/api` straight to backend services and `/` to `web` in `gateway/nginx.conf` and `docker-compose.yml` waits on `T-008`.

| Prefix | Service | Used for |
|---|---|---|
| `/api/auth` | [auth](auth.md) | sign-in, refresh, sign-out |
| `/api/quizzes` | [quizzes](quizzes.md) | list, start, display time, answers, submit |
| `/api/grading` | [grading](grading.md) | signals and review |

The client neither publishes nor consumes events, and it does not call the [event-collector](event-collector.md).

## Session today

On branch `LMS-45-web-login` (#63):
- The access token is kept strictly in React memory, never in browser storage or cross-tab messages. The refresh token is an `HttpOnly` cookie of `auth`.
- Proactive refresh runs 60 s before `expires_in` elapses (minimum 10 s). Refresh calls are deduplicated in-tab and serialized across tabs with `navigator.locks.request("examory-refresh", ...)` (falling back to single-tab deduplication with a `console.warn` when Web Locks are unavailable).
- Only a `401` from `/api/auth/v1/auth/refresh` ends a session. Network errors, `429` and `5xx` keep the signed-in user, retry with exponential backoff honouring `Retry-After`, and show a connection banner with Retry; initial bootstrap outages show `"Cannot reach the server"` with Retry instead of redirecting to `/login`.
- `fetchWithAuth()` allows at most one refresh per request and records a 5 s cooldown when a retried request is still `401` or refresh fails, preventing refresh loops against always-401 services.
- `applySession()` preserves the previous `user` object reference when `id`, `email`, `display_name`, `role`, `status` and `group_id` are unchanged.
- Sign-out clears the session only after `/api/auth/v1/auth/logout` responds `204` (or `401`); on failure the user stays signed in with an error and Retry. Confirmed sign-out broadcasts `{ type: "signed_out" }` (no tokens) over `BroadcastChannel("examory-auth")` so other tabs clear their in-memory session and navigate to `/login`.

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `EXAMORY_GATEWAY_URL` | `http://localhost:8000` | gateway URL for `npm run dev` rewrites. Use `localhost` (not `127.0.0.1`): `auth` compares host names and answers `403 origin_forbidden` on mismatch |

## Known defects

- The timer is wrong after leaving the attempt and coming back: a browser test of the review against a mock gateway showed 2:00 on the screen with 107 s left on the server.
- The submit dialog counts answers on the screen. An answer that failed to save looks saved.
- Every click is saved at once and the server counts it as a change, which feeds the anomaly model.
- A failed reload after a token refresh removes the running quiz from the screen.
- Clearing the last checkbox gets an error, because the server needs at least one option.
- All requests still pass through the Next.js server in local dev; `gateway/nginx.conf` `location /` and the Compose `web` service wait on `T-008` so the gateway sees real client addresses in shared environments.
- The quiz list shows the first 20 quizzes, oldest first, and ignores the rest.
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
