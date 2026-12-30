# T-101 The Telegram bot is linked safely and only rings the doorbell

Owner: Aitbek. Phase: 4. Depends on: T-036, T-039, T-045, T-047, T-100. Size: L. YouTrack: LMS-153.

## Goal

A signed-in user links a Telegram account after a stored consent and gets short messages with a link to Examory. Service `telegram` is the only holder of the bot token. A leak, a rotation and an outage have a runbook and a switch. Requirements: FR-336 to FR-338, FR-340, FR-342, FR-343.

## Read

- `documentation/architecture/decisions/ADR-013-telegram-doorbell.md`
- `documentation/product/agents-and-bots.md` (section "Telegram bot and Mini App")
- `documentation/product/requirements/channels.md` (FR-336 to FR-343, FR-349)
- `documentation/security/privacy.md`
- `documentation/operations/runbooks.md` (section "Leaked secret")

## Do

1. Create `services/telegram` with two programs. `cmd/webhook` faces the Internet and has neither the bot token nor the right to exchange tokens. `cmd/worker` handles updates, sends messages and holds both. Library: `github.com/go-telegram/bot`, v1.33.0 of 28 Dec 2026 or newer, behind an own interface.
2. Linking belongs to module `people` in `core`:
   - tables `external_identities` (user, provider, encrypted subject, HMAC for lookup, linked_at, revoked_at) and `link_attempts` (session, state hash, encrypted PKCE verifier, token hash, claimed name, expires_at, state `started`, `claimed`, `confirmed`, `rejected`, `expired`, `conflict`);
   - routes for the web channel only: start, callback, confirm, delete under `/api/people/v1/telegram/link`. Start needs a sign-in not older than 5 minutes.
3. Main way: Telegram Login by OpenID Connect with code flow, PKCE S256 and `go-oidc`, state bound to a short `SameSite=Lax` cookie. Use the claim `id` as the Telegram user id. When `id` is missing, refuse the link and never use `sub` instead. The web page shows the Telegram name and asks for confirmation.
4. Fallback: a deep link with a random token of 43 characters, stored as a hash, valid 5 minutes, one use, private chat only. The bot only records who opened it; the web session confirms. A second claimant cancels the attempt.
5. A Telegram account that is linked elsewhere is refused. Staff can unlink it after an identity check, with a reason and an audit record.
6. Consent text and version from T-047 are stored before the link is confirmed. The text names the transfer abroad. Without this consent only public and doorbell texts may be sent.
7. `people` passes user id and Telegram id to the worker by an internal call, and publishes `identity.linked` and `identity.unlinked` without the Telegram id. The worker keeps `chats` with the id encrypted by a key outside the database and an HMAC column. Unlinking, end of study or 180 days without use delete it in both places.
8. Webhook on the hooks host of T-045: random path, `X-Telegram-Bot-Api-Secret-Token` compared in constant time, body up to 1 MiB, `allowed_updates` of `message`, `callback_query`, `my_chat_member`. Wrong secret gives 401. Store `update_id`, encrypted sender id and the command or button id, then answer 200. Free text and file ids are dropped at once. Do not use the handler of the library: it answers 200 to a wrong secret.
9. Commands in a private chat: `/start`, `/today`, `/deadlines`, `/defence`, `/settings`, `/unlink`, `/help`, `/privacy`, in three languages. In a group the bot shows nothing personal and leaves. A file gets the link to the upload page and is not downloaded.
10. Reading data: exchange (Telegram id, update id) for a 60 second token with scopes `schedule:read`, `defence:read`, `notifications:manage`. Limit exchanges per user and in total, with an alert.
11. Sending: `POST /internal/v1/messages` with a delivery id from T-100, safe to repeat, writes a River job. One active sender (PostgreSQL advisory lock) with a limiter in the process: 25 messages per second, 5 kept for urgent ones, 1 per second per chat. After the hand-over only this service retries. The result returns as `delivery.updated`; add topic and schema to the contract.
12. On 429 pause that chat. Pause everything only when several chats get 429 in a short window. 403 and "chat not found" are permanent, a timeout is `unknown`: urgent messages are repeated, others are not. A moved deadline sends a new message and edits the old one to "replaced".
13. One switch stops bot, sending and token exchange and leaves the queue in place. Staff functions are off by default, and turning them on is audited.
14. Every 5 minutes compare webhook address, menu button and commands with the expected values, and alert on a difference, on `pending_update_count` and on `last_error_message`. Long polling is the tested emergency mode.
15. Separate bots for development, staging and production. Add a gitleaks rule for the plain token format to hook and CI. Extend `runbooks.md`: leak, rotation, outage, wrong message.
16. Write a fake Bot API with limits and faults for tests. Ask the owner to create real bots; the token goes into the secret store, never into the chat or a file in git.

## Done when

- A test sends 200 updates, some of them twice, and kills the worker between storing and processing: no update is lost and each `update_id` has one effect. Today no service exists.
- Reused state, expired attempt, another browser, missing `id`, missing confirmation and an account linked elsewhere create no link.
- One chat that gets 429 does not delay messages of other chats.
- 5,000 fake recipients finish within 240 seconds, and urgent messages in that time have a p95 of at most 5 seconds (targets).
- `/today` in a group chat returns no personal data. A document sent to the bot causes no `getFile` call.
- After `/unlink` the encrypted id is gone from both databases and no message is sent.
- A fake token in a Go file, a YAML file and a log fixture is blocked by hook and CI, and no log or error of the service contains the token.
- A rotation on staging with the fake or a test bot loses no update; date and result are in the history entry.

## Do not

- Do not offer Telegram as a way to sign in to Examory.
- Do not send grades, reasons, medical facts, signals or names of other people, also not in a button address.
- Do not build defence buttons or the Mini App here (T-103), and no teacher functions.
