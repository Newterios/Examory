# Examory Web Client

Next.js (App Router, TypeScript, Tailwind CSS) web client for Examory. Implements project setup, login, and token refresh (`LMS-45`), the student quiz-taking flow (`LMS-46`), and the teacher risk review screen (`LMS-47`) aligned with the `auth`, `quizzes`, and `grading` service contracts from `LMS-38` (PR #31) and the design tokens in [`../docs/04_uml/prototypes/student_design_tokens.md`](../docs/04_uml/prototypes/student_design_tokens.md).

## Requirements

- Node.js `>=22.22.2` (see `engines` in `package.json`).

## Local Setup

1. Install dependencies:
   ```bash
   cd web
   npm ci
   ```
2. Configure the API gateway target (optional — defaults to `http://localhost:8000`):
   ```bash
   cp .env.example .env.local
   ```
   Set `EXAMORY_GATEWAY_URL` to `http://localhost:8000` (port `8080` is Kafka UI in Compose).
   Use `localhost`, not `127.0.0.1`: the `auth` service compares the host name in `Origin` with the request `Host` header and answers `403 origin_forbidden` when they do not match. Next.js proxies `/api/:path*` to `${EXAMORY_GATEWAY_URL}/api/:path*` so `HttpOnly; SameSite=Strict` refresh cookies and `Origin` checks work same-origin during local development.
3. Start the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` (redirects to `/login`).

## Scripts

- `npm run dev` — start the Next.js development server.
- `npx next typegen` — generate Next.js route types (run before `npx tsc --noEmit` on a clean checkout).
- `npx tsc --noEmit` — run TypeScript type checking.
- `npm run lint` — run ESLint.
- `npm test` — run Vitest + Testing Library unit tests.
- `npm run build` — build the production standalone bundle.

## Production Container

`web/Dockerfile` builds a multi-stage, non-root (`nextjs`, uid `1001`) standalone Next.js image (`output: "standalone"` in `next.config.ts`). Wiring `web` into `docker-compose.yml` and adding `location /` (with its own security headers) in `gateway/nginx.conf` so nginx forwards `/api` straight to the backend services is blocked until `T-008` merges.

## Routes

- `/login` — sign-in form with RFC 9457 error handling.
- `/dashboard` — account summary, assigned quizzes (students, paginated and sorted), and the teacher Risk review entry card.
- `/quizzes/[quizId]` — quiz details, `Asia/Almaty` availability window, and server-authoritative Start / Resume attempt actions.
- `/attempts/[attemptId]` — timed quiz runner (monotonic server-synced countdown, ~800 ms debounced saves with retry, server-confirmed submit confirmation dialog with `Idempotency-Key`, and finalized result view).
- `/risks` — teacher-only list of risk signals (defaults to `Open`, cancels stale filter/pagination requests, displays the uncalibrated experimental label for anomaly signals).
- `/risks/[riskId]` — teacher-only signal explanation, category-aware evidence panel (`risk.behavior_anomaly` with `per_question` table, `risk.plagiarism` matches/spans, neutral fallback for unknown types), human-in-the-loop notice, single evidence fetch per load/explicit reload, and confirm/dismiss form. Administrators do not have default access to signals or evidence.

## Auth Contract & Token Refresh

All requests target `/api/auth/*`:

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/v1/auth/login` | Exchange `{email, password}` for an in-memory access token and `HttpOnly` refresh cookie |
| `POST` | `/api/auth/v1/auth/refresh` | Silently restore or rotate the session using the refresh cookie |
| `POST` | `/api/auth/v1/auth/logout` | Revoke the session family and clear the refresh cookie |

Access tokens are kept strictly in React memory (never persisted in `localStorage`, `sessionStorage`, or cross-tab messages). Error responses follow RFC 9457 (`application/problem+json`).

Token refresh and sign-out behavior:
- **Proactive refresh:** after login or refresh, `AuthProvider` schedules a background refresh 60 seconds before `expires_in` elapses (minimum 10 seconds).
- **Two-tab serialization:** `refreshSession()` combines an in-tab single-flight promise with `navigator.locks.request("examory-refresh", ...)` so two open tabs take turns rotating the `HttpOnly` cookie instead of triggering reuse detection. The Web Locks API requires a secure context (`localhost` or HTTPS); when unavailable, it falls back to in-tab deduplication and logs a `console.warn` message.
- **Transient failure resilience:** only a `401` from `/api/auth/v1/auth/refresh` ends the session. On a network error, `429`, or `5xx`, the signed-in user stays on screen, retries run with exponential backoff honouring `Retry-After` (seconds or HTTP-date), and a connection banner with a manual Retry button is shown. If the initial session check hits an outage, pages show `"Cannot reach the server"` with Retry instead of redirecting to `/login`.
- **401 retry limit:** `fetchWithAuth()` allows at most one refresh per request (excluding `/api/auth/v1/auth/*`). If the retried request is still `401` (or refresh fails), it returns that `401` response and pauses further refresh attempts for 5 seconds so an always-401 service cannot loop.
- **Stable user object:** `applySession()` preserves the previous `user` object reference when `id`, `email`, `display_name`, `role`, `status`, and `group_id` are unchanged.
- **Confirmed and cross-tab sign-out:** sign-out clears the session only after `/api/auth/v1/auth/logout` confirms with `204` (or `401` when already expired). On failure, the user remains signed in with an error and Retry button. On confirmation, `{ type: "signed_out" }` (no tokens) is sent over `BroadcastChannel("examory-auth")` so other tabs clear their in-memory session and navigate to `/login`.

## Quizzes Contract (`LMS-46`)

All quiz requests run through `fetchWithAuth()` against `/api/quizzes/*` (proxied to `quizzes` via the gateway):

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/quizzes/v1/quizzes` | List published quizzes assigned to the student's group |
| `GET` | `/api/quizzes/v1/quizzes/{quizId}` | Fetch quiz summary, `attempts_used`, and `active_attempt_id` |
| `POST` | `/api/quizzes/v1/quizzes/{quizId}/attempts` | Start a new authorized attempt |
| `GET` | `/api/quizzes/v1/attempts/{attemptId}` | Load attempt questions, current selections, and server `remaining_ms` |
| `POST` | `/api/quizzes/v1/attempts/{attemptId}/questions/{questionId}/shown` | Record first display time (server clock) |
| `PUT` | `/api/quizzes/v1/attempts/{attemptId}/answers/{questionId}` | Save `{selected_option_ids}` (awaits `shown`; retries once on `409 question_not_shown`) |
| `POST` | `/api/quizzes/v1/attempts/{attemptId}/submit` | Finalize attempt with a stable `Idempotency-Key` header |

## Grading / Risk Review Contract (`LMS-47`)

All grading requests run through `fetchWithAuth()` against `/api/grading/*` (proxied to `grading` via the gateway). Only teachers may read risk signals, inspect evidence, or submit review decisions. Administrators do not have default access to signals or evidence.

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/grading/v1/risks` | List signals filtered by `status`, `course_id`, `quiz_id`, paginated by `cursor` |
| `GET` | `/api/grading/v1/risks/{riskId}` | Load signal explanation, evidence, attempt summary, `ETag: "v<version>"` (audited) |
| `POST` | `/api/grading/v1/risks/{riskId}/review` | Confirm or dismiss with `{decision, comment}`, `If-Match`, and `Idempotency-Key` |

## Design Tokens & Accessibility

Colors, typography (`Geist` 400/500/600 with `latin`, `cyrillic`, and `cyrillic-ext` subsets for Kazakh letters `Ә, Ғ, Қ, Ң, Ө, Ұ, Ү, Һ, І`), spacing, border radii (`8px` cards, `6px` buttons/inputs), high-contrast control borders (`--border-control: #767E8A`), focus-visible outlines (`2px solid #1F3A5F`, `2px` offset), and `44px` minimum mobile touch targets follow [`student_design_tokens.md`](../docs/04_uml/prototypes/student_design_tokens.md).

Accessibility and UI-state checks (`LMS-48`) are documented in [`docs/accessibility-checklist.md`](docs/accessibility-checklist.md) and verified by `src/__tests__/a11y-and-states.test.tsx` (`axe-core`), `src/__tests__/contrast.test.ts`, and `src/__tests__/route-titles.test.ts`.
