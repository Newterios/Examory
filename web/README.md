# Examory Web Client

Next.js (App Router, TypeScript, Tailwind CSS) web client for Examory. Implements project setup, login, and token refresh (`LMS-45`), the student quiz-taking flow (`LMS-46`), and the teacher/admin risk review screen (`LMS-47`) aligned with the `auth`, `quizzes`, and `grading` service contracts from `LMS-38` (PR #31) and the design tokens in [`../docs/04_uml/prototypes/student_design_tokens.md`](../docs/04_uml/prototypes/student_design_tokens.md).

## Local Setup

1. Install dependencies:
   ```bash
   cd web
   npm install
   ```
2. Configure the API gateway target (optional — defaults to `http://localhost:8080`):
   ```bash
   cp .env.example .env.local
   ```
   Set `EXAMORY_GATEWAY_URL` to the running Nginx API gateway URL. Next.js proxies `/api/:path*` to `${EXAMORY_GATEWAY_URL}/api/:path*` so `HttpOnly; SameSite=Strict` refresh cookies and `Origin` CSRF checks work same-origin during local development.
3. Start the development server:
   ```bash
   npm run dev
   ```
   Open `http://localhost:3000` (redirects to `/login`).

## Scripts

- `npm run dev` — start the Next.js development server.
- `npx tsc --noEmit` — run TypeScript type checking.
- `npm run lint` — run ESLint.
- `npm test` — run Vitest + Testing Library unit tests.
- `npm run build` — build the production bundle.

## Routes

- `/login` — sign-in form with RFC 9457 error handling.
- `/dashboard` — account summary, assigned quizzes (students), and Risk review entry card (teachers/admins).
- `/quizzes/[quizId]` — quiz details, `Asia/Almaty` availability window, and Start / Resume attempt actions.
- `/attempts/[attemptId]` — timed quiz runner (server-synced countdown, `shown` tracking, serialized answer saving with retry, submit confirmation dialog with `Idempotency-Key`, and finalized result view).
- `/risks` — teacher/admin list of risk signals with status, course ID, and quiz ID filters plus pagination.
- `/risks/[riskId]` — signal explanation, evidence panel (`mean_answer_time_ms`, nullable `z_score`, `synchronous_with`), human-in-the-loop notice, and confirm/dismiss form (teachers only; admins read-only).

## Auth Contract & Token Refresh

All requests target `/api/auth/*` (proxied to `auth` via the gateway):

| Method | Path | Purpose |
|---|---|---|
| `POST` | `/api/auth/v1/auth/login` | Exchange `{email, password}` for an in-memory access token and `HttpOnly` refresh cookie |
| `POST` | `/api/auth/v1/auth/refresh` | Silently restore or rotate the session using the refresh cookie |
| `POST` | `/api/auth/v1/auth/logout` | Revoke the session family and clear the refresh cookie |
| `GET` | `/api/auth/v1/me` | Fetch the current user profile with `Authorization: Bearer <token>` |

Access tokens are kept strictly in React memory (never persisted in `localStorage` or `sessionStorage`). Error responses follow RFC 9457 (`application/problem+json`).

Token refresh behavior:
- **Proactive refresh:** after login or refresh, `AuthProvider` schedules a background refresh 60 seconds before `expires_in` elapses (minimum 10 seconds).
- **Single-flight deduplication:** `refreshSession()` shares one in-flight `POST /api/auth/v1/auth/refresh` promise across concurrent callers so parallel requests never trigger `auth`'s refresh-token reuse detection.
- **401 retry:** `fetchWithAuth()` attaches the bearer token, retries once after a single-flight refresh on `401` (excluding `/api/auth/v1/auth/*` endpoints), and clears the session if refresh fails.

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

All grading requests run through `fetchWithAuth()` against `/api/grading/*` (proxied to `grading` via the gateway). Only teachers and administrators may read risk signals; only teachers may submit reviews (`FR-25`, `FR-26`).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/api/grading/v1/risks` | List signals filtered by `status`, `course_id`, `quiz_id`, paginated by `cursor` |
| `GET` | `/api/grading/v1/risks/{riskId}` | Load signal explanation, evidence, attempt summary, `ETag: "v<version>"` (audited) |
| `POST` | `/api/grading/v1/risks/{riskId}/review` | Confirm or dismiss with `{decision, comment}`, `If-Match`, and `Idempotency-Key` |

## Design Tokens & Accessibility

Colors, typography (`Geist` 400/500/600), spacing, border radii (`8px` cards, `6px` buttons/inputs), focus-visible outlines (`2px solid #1F3A5F`, `2px` offset), and `44px` minimum mobile touch targets follow [`student_design_tokens.md`](../docs/04_uml/prototypes/student_design_tokens.md).

Accessibility and UI-state checks (`LMS-48`, `NFR-14`, `NFR-15`) are documented in [`docs/accessibility-checklist.md`](docs/accessibility-checklist.md) and verified by `src/__tests__/a11y-and-states.test.tsx` (`axe-core`).
