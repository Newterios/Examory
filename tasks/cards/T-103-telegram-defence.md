# T-103 A student signs up for a defence inside Telegram with the same rules as the web

Owner: Syrym. Phase: 4. Depends on: T-080, T-101. Size: L. YouTrack: LMS-154.

## Goal

A student with a linked account sees defence days, the own place and changes in the bot, ranks days in a small Mini App and watches the live place there. Every rule stays in module `defence`. All other links open the normal web client. Requirements: FR-339, FR-341.

## Read

- `documentation/product/defence-queue.md`
- `documentation/product/agents-and-bots.md` (section "Telegram bot and Mini App")
- `documentation/architecture/decisions/ADR-013-telegram-doorbell.md`
- `documentation/product/requirements/channels.md` (FR-339, FR-341)
- `documentation/security/access.md`

## Do

1. Bot part in `services/telegram/cmd/worker`: `/defence` lists open days, the own wishes and the own place. Buttons: open ranking, take a free place, give the place back, undo. Reminder and "you are next" come from T-100.
2. Table `callback_actions`: random id of 128 bits, user, action, target, version of the target, expires_at, used_at. The button carries only `v1:` and the id, below the limit of 64 bytes. When it is pressed, the service checks person, expiry and first use, then calls the defence API, which checks right and version again.
3. One exchanged token allows one booking change (scope `defence:write`). Send an `Idempotency-Key` made from the action id.
4. Mini App: new app `web/apps/miniapp` in the workspace, a static Vite build on its own host, with components from `web/packages/ui` and the ranking component of T-080 moved into a shared package. Two screens: rank days, live place. No agenda, uploads, grades, excuses or quizzes; these are links to the web client. Today's plan is the bot command `/today`.
5. Session program `services/telegram/cmd/miniapp`: accepts `initData` once and creates a server session of at most 2 hours.
   - Check only the Ed25519 signature with Telegram's public key and the bot id. The way with the bot token (HMAC) is not implemented, so this program needs no bot token.
   - `auth_date` is at most 10 minutes old and not in the future; a hash of used data is kept for that time.
   - The account must be linked. If it is not, show a page that opens the link in the web client.
   - Cookie: `Secure`, `HttpOnly`, `Partitioned`, own host. No token in the page or in browser storage.
   - Scopes `defence:read` and `defence:write` only, with the Mini App channel of T-039.
6. A copied valid `initData` is the remaining risk when the bot token leaks. Therefore: the first "take" or "give back" of a new session asks for one confirmation in the signed-in web client; ranking does not, because it can be changed until sign-up closes. Every change also writes a notice to the inbox. The switch of T-101 ends all Mini App sessions.
7. `startapp` and other start values only choose a screen. They give no right to an object.
8. Headers: `script-src` own host and only what Telegram really needs, `frame-ancestors` only for the Telegram Web origins that you measured in a test, no other host in the network list.
9. Live place: server-sent events with the cookie, coalesced, with a random delay before the page reads again. When the stream is lost, show the time of the last state.
10. Follow the Telegram theme, safe areas and back button with a pinned SDK. Contrast must pass in the light and the dark theme. Three languages from the shared messages.
11. Changeover: write a section in `documentation/product/defence-queue.md`. The present queue product keeps its own bot and runs until its term ends; Examory uses another bot, because one token has one webhook. No chats, names or history are imported, each student links again. Name the date when a group changes and who tells it.
12. Tests: fake Bot API, signed test data made with a test key pair, Playwright for the two screens, and a check by hand on iOS, Android, Desktop and Telegram Web.

## Done when

- 200 parallel sign-ups through bot, Mini App, web and MCP for 25 places give 25 different numbers, and all clients show the same place. Before this task bot and Mini App have no sign-up, so the test fails.
- A button pressed twice, after its expiry, by another person or after the entry changed has no second effect.
- `initData` that is changed, older than 10 minutes, dated in the future or used before gives 401.
- The Mini App session gets 403 on every route outside defence, tested against the full route list.
- Changing `startapp` to an object of another student shows "not found".
- After a full scenario a scan of local and session storage finds no token or personal data.
- The page refuses to load in a frame of a foreign host.
- With the switch of T-101 off, open sessions end within 60 seconds.
- The code of bot and Mini App contains no rule about order, places or times; a review confirms this.

## Do not

- Do not add timetable, uploads or grades to the Mini App.
- Do not copy code or data of the private queue product without the owner's yes for each file.
- Do not build teacher actions such as call next or finish.
- Do not mark attendance or an outcome from Telegram.
