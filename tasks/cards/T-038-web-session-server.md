# T-038 The browser holds one HttpOnly cookie and no token

Owner: Syrym. Phase: 1. Depends on: T-011, T-036. Size: L. YouTrack: LMS-86.

## Goal

The browser holds one HttpOnly cookie with an opaque value and no token. The Next.js server signs in through Keycloak, keeps the tokens, checks where a request comes from and forwards only listed routes. Several tabs, a lost answer and a restart end nobody's session. Requirements: FR-64.

## Read

- `documentation/web/architecture.md` (section "Backend for the browser")
- `documentation/architecture/decisions/ADR-006-web-bff.md`
- `documentation/security/access.md` (tokens, step-up)
- `web/next.config.ts`
- `web/src/lib/auth/context.tsx`
- `.claude/rules/web.md`

## Do

1. Read the guides in `web/node_modules/next/dist/docs/` for route handlers, request interception and content security policy before writing code.
2. Session store: PostgreSQL database `web_sessions` with the roles of T-030. Table: SHA-256 of the session id, person id, encrypted tokens, `acr`, time of sign-in, last use, idle and absolute end, short device label. Only the hash of the id is stored. Staff: 1 hour idle, 24 hours in total. The value for students is open; use the same and mark it in the settings.
3. Sign-in: authorization code with PKCE and the client `web` of T-036. The state before the return from Keycloak lives in its own short `SameSite=Lax` cookie, because a Strict cookie is not sent on that return. After sign-in create a new session id. The return address is checked against a list of own paths.
4. Session cookie: name `__Host-Http-examory_session`, `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`. RFC 10017 recommends a prefix that shows the cookie was set by HTTP. A first visit from a foreign link (mail, Telegram) arrives without the cookie; answer it with a small same-origin page that loads the target once.
5. Forwarding: replace `rewrites()` in `next.config.ts` by one route handler with a list of method and path pattern. Unlisted gives 404. It adds the access token, removes `Cookie`, `X-Forwarded-*` and simulation headers of the client, passes the request id, limits size and time, and streams the body. Do not log tokens, bodies or query strings.
6. Client address: the gateway stands in front of `web` and passes one address header. `web` forwards it, and services trust it only from the address of `web`. In #63 Next.js stands in front of the gateway, so all users share one address.
7. Refresh on the server: one refresh per session at a time under a row lock, other requests wait for its result. A refresh whose answer was lost must not end the session: retry once, then ask for a new sign-in without deleting unsaved work on the page.
8. Changing requests need the cookie, an `Origin` or `Sec-Fetch-Site` of our own origin, and the header `X-Examory-CSRF` with the value of the session. JSON only. Otherwise 403 with a stable code.
9. Sign-out deletes the session, ends the Keycloak session and tells other tabs through `BroadcastChannel`. A changed role or a deactivated account ends sessions too.
10. Step-up: when a service answers 401 `insufficient_user_authentication`, the page explains why, asks Keycloak with `acr_values` and `max_age`, and repeats the action once after the person confirms.
11. Headers on every signed-in response, also errors: `Cache-Control: private, no-store`, `X-Robots-Tag: noindex, nofollow`, HSTS, `frame-ancestors 'none'`, a policy with a nonce per request and `strict-dynamic`, no camera or microphone. Turn off `cacheComponents` and `partialPrefetching`, which are on today and do not work with a nonce. No Server Actions, no image optimizer. `robots.txt` of the application host has no Disallow, so that crawlers can read noindex. Add an endpoint that receives policy reports without personal data.
12. Client code: `AuthProvider` keeps only the person and the CSRF value. Remove `access_token` from types, state, timers and tests. A 401 of a normal request never signs out by itself.
13. If the session store does not answer, a page shows "sign-in is not available now" and keeps typed text. The exam path must not depend on it later (T-048), so keep session check and page code apart.
14. Correct `web/README.md`, `documentation/architecture/services/web.md` and the threat model.
15. Page "Where you are signed in" (FR-64): device label, time of sign-in, last use, the mark "this device", a button to end one session and one to end all others. Ending a session deletes its row and ends its Keycloak session. The list shows no address and no session id.

## Done when

- A Playwright test searches the page source, scripts, `localStorage`, `sessionStorage`, IndexedDB and all responses for a token and finds none. Today the login answer contains `access_token`.
- Ten tabs opened at once after the access token expired keep one session, and Keycloak sees one refresh.
- Tests pass for: lost refresh answer, restart of `web`, restart of the session database, sign-out in one of two tabs, deactivated account.
- A cross-origin form and a cross-origin `fetch` to a changing route get 403. A link from another site ends on the target page while signed in, in Chromium, Firefox and WebKit.
- A route that is not on the list gives 404 and never reaches a service.
- Two users load the same addresses in parallel 1,000 times through the gateway, and no answer contains the other user's marker.
- Every route has zero policy violations, and every signed-in response, also 404 and 500, has `no-store` and `noindex`.
- The logs of a service show two different client addresses for two browsers behind the gateway.
- The flows sign-in, quiz and review of T-018 pass.
- A session ended on another device is refused at its next request. The session of another person answers 404, both for reading and for ending.

## Do not

- No separate Go service for this (ADR-006). `web` decides no rights.
- MCP, CLI, bot and the Mini App never use this path.
- No single sign-on with the university before the owner has an answer from it.
- No visual redesign; that is T-071 and T-072.
