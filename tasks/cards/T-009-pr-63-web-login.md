# T-009 #63: web login keeps the session through network errors, two tabs and sign-out

Owner: Syrym. Phase: 0. Depends on: T-008. Size: M. YouTrack: LMS-45.

## Goal

A signed-in person stays signed in when the network fails for a moment or two tabs refresh together. Signing out ends the session in every tab.

## Read

- `web/src/lib/auth/context.tsx` and `web/src/lib/auth/api.ts` (branch `LMS-45-web-login`)
- `web/src/components/auth/LoginForm.tsx`
- `web/next.config.ts`
- `gateway/nginx.conf`
- `documentation/architecture/services/web.md`
- `.claude/rules/web.md`
- `documentation/security/private/T-009.md` (local file, ask Aitbek when it is missing)

## Do

Pull request #63, branch `LMS-45-web-login`, base `main`. First bring `origin/main` into the branch (`git merge origin/main`): the core is there after T-008, and the board, the rules and the git hooks come from there. `web/AGENTS.md` asks to read the guides bundled with Next.js 16 before changing its settings.

1. Gateway address. `web/next.config.ts`, `web/.env.example` and `web/README.md` use `http://localhost:8080`, which is Kafka UI in Compose. Use `http://localhost:8000`. Explain that it has to be `localhost` and not `127.0.0.1`: auth compares host names and answers 403 `origin_forbidden`.
2. Failed refresh. `refresh()` and `bootstrapSession()` treat every error as the end of the session. Clear the session only on 401 from `/api/auth/v1/auth/refresh`. On a network error, 429 or 5xx keep the user, retry with growing delays, honour `Retry-After`, and show a connection message. When the page opens during an outage, show "cannot reach the server" with Retry and not the login form.
3. Endless loop. `fetchWithAuth()` refreshes on 401, and each refresh stores a new user object that starts the page effects again. One request may cause one refresh: if the repeated request is still 401, return that answer and show an error. Remember for a short time that a fresh token was refused, so other calls do not refresh again. Do this together with step 2, because today signing the user out is the only brake.
4. Stable user. `applySession()` keeps the same user object when id, role, group and name did not change. Pages of #64 and #65 depend on it.
5. Two tabs. `inflightRefresh` in `api.ts` works inside one tab only, and auth revokes the session when one refresh cookie is used twice. Run the refresh inside `navigator.locks.request("examory-refresh", ...)`, so tabs take turns and the second one uses the new cookie. The Locks API needs a secure context: `localhost` and HTTPS have it. Without it fall back to the present behaviour and log a warning. Correct the README, which says this can never happen.
6. Sign-out. The page shows the signed-out state only after auth has confirmed the end of the session with 204, and then every tab goes to `/login`. When the request fails, the page says so and offers Retry. Messages between tabs carry no token. Details and tests are in part A of the private note.
7. Login form. After a sign-in the form is empty and can be used again. Today the button stays locked after sign-out until the page is reloaded. Remove `cacheComponents` and `partialPrefetching`. Details and tests are in part B of the private note.
8. Real address. Next.js forwards all calls, so the gateway sees one address for everybody and its limits hit the whole class. For shared environments add a `Dockerfile` for `web`, a Compose service `web` and `location /` in `gateway/nginx.conf`; nginx sends `/api` straight to the services. The strict `Content-Security-Policy` of the server block is made for JSON: give `location /` its own full set of headers. The rewrite in `next.config.ts` stays for `npm run dev`. Aitbek reviews these files.
9. Small items: `engines` in `web/package.json` (Node 22.22.2 or newer, or 24.15 or newer); README says to run `npx next typegen` before `tsc`; `cyrillic` and `cyrillic-ext` subsets for Geist in `web/src/app/layout.tsx`, checked with Kazakh letters; remove unused template files and `getMe()`; repair the pull request text.
10. Tests in `web/src/lib/auth/__tests__/` and `web/src/components/auth/__tests__/`: refresh with network error, 429 and 503; service that always answers 401; two providers that share one cookie rule; the sign-out tests of the private note; return to the login form.
11. Run login, refresh and sign-out against `make m4` and write the result into the pull request. Get one review, then merge after the user's yes.

## Done when

- The workflow `web` of T-002 runs lint, types, tests and build for this branch and is green.
- Test: a 503 on the background refresh keeps the user and the page. Fails today.
- Test: with a service that always answers 401, one user action causes at most one refresh. Fails today; the review counted 4907 calls in 5.9 s.
- Test: two tabs that refresh at the same time both stay signed in and no reuse is reported. Fails today.
- The sign-out and login form tests of the private note pass. They fail today.
- Through the gateway in Compose `/login` loads, and the audit record of a login shows the address of the client container and not of `web`.
- `gh pr view 63 --json state` shows `MERGED`.

## Do not

- Do not store tokens in `localStorage`, `sessionStorage` or a message between tabs.
- Do not build the cookie session with a server side here. T-038 replaces this client logic.
- Do not ask auth for a grace period, and do not weaken reuse detection.
- Do not add dashboards or quiz screens. They belong to #64 and later.

## Status note (2026-12-30)

Status: **blocked**. All client-side fixes and tests on `LMS-45-web-login` are implemented locally (gateway default `http://localhost:8000` with `localhost` host-name CSRF note; refresh resilience with exponential backoff and `Retry-After` honouring; bootstrap `"Cannot reach the server"` state with Retry; single-refresh + 5 s cooldown on always-401 services; stable `user` reference; `navigator.locks.request("examory-refresh", ...)` two-tab serialization with single-tab fallback warning; confirmed sign-out on `204`/`401` with `"You are still signed in."` + Retry on failure, token-free `BroadcastChannel("examory-auth")` cross-tab sign-out, and full-page `window.location.replace("/login")` reload; login form reset after sign-in and password cleared on error, plus removal of `cacheComponents`/`partialPrefetching`; `output: "standalone"` + non-root multi-stage `web/Dockerfile` and `web/.dockerignore`; Node `>=22.22.2` `engines`; `npx next typegen` README instruction; Geist `latin`, `cyrillic`, and `cyrillic-ext` subsets; removed unused template SVGs and `getMe()`; updated auth tests).

Blocked on:
- **T-008** (`origin/LMS-38-m4-quiz-core`, PR #31) is not merged into `main`, so `gateway/nginx.conf` (adding `location /` with its own security headers), Compose service `web`, and the live `make m4` login/refresh/sign-out + client-IP audit check cannot be completed here.
- **Pull request / merge:** PR #63 review and merge wait on T-008 and user approval.

Container and browser verification (2026-12-30, Docker `29.10.1`, Chrome `159.0.8154.113`):
- `docker build -t examory-web-p1:test web` passed (multi-stage `node:22-alpine`, Next.js `16.5.3` Turbopack standalone output).
- `docker run -d --name examory-p1-web -p 3010:3000 examory-web-p1:test` booted cleanly (`Ready in 0ms`); `http://localhost:3010/login` returned HTTP `200` (`11231` bytes); `docker exec examory-p1-web id` confirmed non-root user `uid=1001(nextjs) gid=1001(nodejs) groups=1001(nodejs)`. No startup crashes or errors in container logs; without a gateway on `localhost:8000` inside the container, Next.js rewrite logged the expected `ECONNREFUSED` proxy error on `/api/auth/v1/auth/refresh` (returning `500`).
- Headless Chrome CDP verification against `http://localhost:3010/login`:
  - Raw standalone container (outage state): zero `console.error` / `pageerror`, `scrollWidth === innerWidth` at `360x800` and `1440x900` (no horizontal overflow), displays `"Cannot reach the server. Please check your connection and try again."` with `Retry` instead of the login form (only expected network `500` log entries for `/api/auth/v1/auth/refresh`).
  - Signed-out form state (CDP `Fetch` fulfilling only `/api/auth/v1/auth/refresh` with `401`): zero `console.error` / `pageerror`, `scrollWidth === innerWidth` at `360x800` and `1440x900`, only expected network `401` log entry.
  - Geist fonts (`400`, `500`, `600`) loaded for `latin`, `cyrillic`, and `cyrillic-ext`. All Kazakh letters (`Ә, Ғ, Қ, Ң, Ө, Ұ, Ү, Һ, І` and lowercase `ә, ғ, қ, ң, ө, ұ, ү, һ, і`, plus sample words and `#email` input) rendered with non-zero widths (`4.03`–`11.82` px) directly via custom font `Geist` (`Geist-SemiBold`, `Geist`, `Geist-Medium` reported by `CSS.getPlatformFontsForNode`) with no system fallback.
  - Production sign-in -> sign-out -> Back button check (`next start` + local mock auth gateway): after sign-out, full-page `window.location.replace("/login")` leaves `/login` with empty email/password and enabled submit button; history contains no `/dashboard` entry and navigating Back exposes zero user data or credentials.
- Temporary container and test image were removed after verification.
