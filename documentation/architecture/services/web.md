# web: web client

Read this when you want to know what the present web client can do and which services it calls. How to build it is in [architecture.md](../../web/architecture.md).

| | |
|---|---|
| Status | in open pull requests #63 (sign-in), #64 (quiz), #65 (risk review), #66 (states and accessibility), each built on the one before; not on main |
| Owner | Syrym |
| Code | `web`, Next.js 16.5, React 19.3, Tailwind CSS |
| Data | none |

## Pages

| Route | Title | For | Content | From |
|---|---|---|---|---|
| `/login` | `Sign in · Examory` | everybody | sign-in form (or `"Cannot reach the server"` with Retry on bootstrap outage) | #63 |
| `/dashboard` | `Dashboard · Examory` | signed-in users | account, connection/sign-out retry banners; all assigned quizzes sorted open -> upcoming -> closed for students; Risk review link for teachers only | #63 to #66 |
| `/quizzes/{quizId}` | `Quiz · Examory` | student | availability window, server-authoritative start or resume | #64 |
| `/attempts/{attemptId}` | `Quiz attempt · Examory` | student | questions, server-synced timer, debounced saving, submit dialog with server-confirmed counts, result | #64 |
| `/risks` | `Risk review · Examory` | teacher | signals defaulting to `Open`, stale-request cancellation, uncalibrated anomaly notice, freshness banner | #65, #66 |
| `/risks/{riskId}` | `Risk signal · Examory` | teacher | category-aware evidence, experimental notice, single fetch per load/reload, confirm or dismiss | #65, #66 |

There are no pages for courses, assignments, files, grades, notifications or administration.

## Services it calls

During local development, the Next.js server proxies `/api/*` to the gateway (`next.config.ts` rewrites). For shared environments, `web/Dockerfile` builds a standalone non-root container; routing `/api` straight to backend services and `/` to `web` in `gateway/nginx.conf` and `docker-compose.yml` waits on `T-008`.

| Prefix | Service | Used for |
|---|---|---|
| `/api/auth` | [auth](auth.md) | sign-in, refresh, sign-out |
| `/api/quizzes` | [quizzes](quizzes.md) | paginated list, start, display time, debounced answers, submit |
| `/api/grading` | [grading](grading.md) | signals and review (teachers only) |

The client neither publishes nor consumes events, and it does not call the [event-collector](event-collector.md).

## Session today

On branch `LMS-48-web-a11y-states` (#66, including #63–#65):
- The access token is kept strictly in React memory, never in browser storage or cross-tab messages. The refresh token is an `HttpOnly` cookie of `auth`.
- Proactive refresh runs 60 s before `expires_in` elapses (minimum 10 s). Refresh calls are deduplicated in-tab and serialized across tabs with `navigator.locks.request("examory-refresh", ...)` (falling back to single-tab deduplication with a `console.warn` when Web Locks are unavailable).
- Only a `401` from `/api/auth/v1/auth/refresh` ends a session. Network errors, `429` and `5xx` keep the signed-in user, retry with exponential backoff honouring `Retry-After`, and show a connection banner with Retry; initial bootstrap outages show `"Cannot reach the server"` with Retry instead of redirecting to `/login`.
- `fetchWithAuth()` allows at most one refresh per request and records a 5 s cooldown when a retried request is still `401` or refresh fails; `sessionEpochRef` drops stale in-flight refreshes across sign-in and sign-out.
- `applySession()` preserves the previous `user` object reference when `id`, `email`, `display_name`, `role`, `status` and `group_id` are unchanged.
- Sign-out clears the session only after `/api/auth/v1/auth/logout` responds `204` (or `401`); on failure the user stays signed in with an error and Retry. Confirmed sign-out broadcasts `{ type: "signed_out" }` (no tokens) over `BroadcastChannel("examory-auth")` so other tabs clear their in-memory session and navigate to `/login`.

## Quiz and risk review today

- Countdown anchors strictly to fresh server `remaining_ms` via monotonic `performance.now()` (immune to system clock jumps), reloads on `visibilitychange`, `pageshow`, `focus`, and `online`, asks the server before auto-submitting at zero (latched on failure to avoid retry storms), debounces settled choices (~800 ms, `"Not saved yet"`), prevents clearing the last checkbox, and blocks submit until unconfirmed answers are saved or explicitly omitted.
- Risk review is teacher-only (`INV-06`; administrators see refusal with zero grading API requests). Evidence renders by category (`risk.behavior_anomaly` with `per_question` table, `reference_scope`, and `peer_comparison`; `risk.plagiarism` with `matches` and `overlap_spans`; neutral fallback for unknown shapes). Anomaly signals carry the uncalibrated experimental notice. List defaults to `Open` and cancels stale filter/`Load more` requests. Signal detail fetches evidence once per `(userId, riskId)` or explicit reload and keeps typed reasons intact on failed reloads.
- Every route exports a unique static `<title>`. Control borders use `--border-control: #767e8a` (>= 3:1) and text pairs avoid opacity fading (>= 4.5:1), verified by `contrast.test.ts`. Statuses and checklists are tracked honestly in `web/docs/accessibility-checklist.md`.

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `EXAMORY_GATEWAY_URL` | `http://localhost:8000` | gateway URL for `npm run dev` rewrites. Use `localhost` (not `127.0.0.1`): `auth` compares host names and answers `403 origin_forbidden` on mismatch |

## Known defects

- All requests still pass through the Next.js server in local dev; `gateway/nginx.conf` `location /` and the Compose `web` service wait on `T-008` so the gateway sees real client addresses in shared environments.
- `listQuizzes` on the server is still oldest-first without a `server_time` field, so the client fetches all pages and falls back to browser `Date.now()` for badge sorting when `server_time` is absent.
- Matched text excerpts for `risk.plagiarism` wait on `T-022`.
- Chrome `159.0.8154.113` headless CDP QA passed for 360 px, 1440 px, 200% zoom, keyboard-only walkthrough, and Kazakh-glyph rendering in Geist against the standalone production build + temporary local mock gateway (`web/docs/accessibility-checklist.md`); the screen-reader smoke check and live `make m4` runs are not done yet.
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
