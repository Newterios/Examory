# Examory Web Client

Next.js (App Router, TypeScript, Tailwind CSS) web client for Examory. Currently implements project setup, login, and token refresh (`LMS-45`) aligned with the `auth` service contract from `LMS-38` (PR #31) and the design tokens in [`../docs/04_uml/prototypes/student_design_tokens.md`](../docs/04_uml/prototypes/student_design_tokens.md).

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

## Design Tokens

Colors, typography (`Geist` 400/500/600), spacing, border radii (`8px` cards, `6px` buttons/inputs), focus-visible outlines (`2px solid #1F3A5F`, `2px` offset), and `44px` minimum mobile touch targets follow [`student_design_tokens.md`](../docs/04_uml/prototypes/student_design_tokens.md).
