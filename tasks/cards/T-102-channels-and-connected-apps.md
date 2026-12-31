# T-102 Users choose channels and control connected apps on one page

Owner: Syrym. Phase: 4. Depends on: T-074, T-095, T-101, T-105. Size: L. YouTrack: LMS-157.

## Goal

On one settings page a user links Telegram, chooses which messages arrive where and when, sees what was sent, and sees every AI client and command-line login with its rights. Each of them can be ended with one click. Requirements: FR-66, FR-318, FR-319, FR-336, FR-345.

## Read

- `documentation/product/agents-and-bots.md`
- `documentation/security/privacy.md` (section "Consent")
- `documentation/web/architecture.md`
- `documentation/web/design.md`
- `documentation/product/requirements/channels.md` (FR-318, FR-319, FR-336, FR-345)

## Do

1. In `web/apps/app` add `/settings/channels` and `/settings/apps`, joined by one navigation entry "Messages and connected apps". Use the components of T-072 and the view pattern of T-073. All calls go through the Next.js server.
2. Channels part:
   - Telegram: start of the link, waiting state, confirmation page with the Telegram name, linked state, unlink. Show also `expired`, `rejected` and "this account is linked to another user" with the way to the service desk;
   - web push: permission is asked only after a click, with a short explanation before the browser dialog; a list of the user's browsers with removal; help for the Home Screen on iPhone and iPad (web push there needs iOS 16.4 or later and an installed web app);
   - e-mail: address, state, and what to do when it was switched off after a permanent failure.
3. Before a channel is switched on, show the consent text of T-047 in the user's language. It names what is sent, where it is stored and that the choice can be withdrawn. Save person, purpose, text version, language and time. No box is ticked in advance. Refusing leaves the inbox as it is.
4. Preferences: a table of message kinds by channels with `at once`, `daily`, `weekly`, `off`, and an override per course. The inbox row is shown as always on. Quiet hours with start, end and time zone; the default is 22:00 to 08:00 in `Asia/Almaty`.
5. Explain in one sentence that a change that would come too late is sent in quiet hours without sound.
6. Delivery history of the last 30 days: time, kind, channel and state in words. `accepted` reads "handed to Telegram", because it does not prove that somebody read it. `unknown` reads "may have arrived".
7. Connected apps part: name of the client, server (`mcp-student`, `mcp-teacher`, `examoryctl`), rights in plain words, date of the consent, last use, button "Disconnect". The list comes from the grants in `identity` through one server route; the browser never talks to the Keycloak administration API.
8. Disconnect ends the grant in `identity`, so the next refresh fails and exchanged tokens end within 60 seconds. The page says this time. "Disconnect all" exists too.
9. When the administrator has switched AI traffic off (T-095), show a notice on this page and keep the list readable.
10. Style the Keycloak consent page for MCP clients in the realm theme of T-036: client name, host of the redirect address, server, each right in one sentence, notice that answers go to this AI provider and may leave Kazakhstan. Clients with a local address get an extra warning. Reading grades is a separate choice that is off at first.
11. Texts in `web/packages/messages/{kk,ru,en}.json`. A native speaker reads the Kazakh consent texts before release; until then mark them as draft.
12. States: nothing linked, Telegram service down, `identity` slow, revoked elsewhere while the page is open, one part of the page unavailable.
13. Page `/settings/privacy` (FR-66):
   - at the first sign-in and after a new version of the text show the privacy notice and the general consent of T-047 in the language of the user;
   - store person, purpose, text version, language and time in module `people`. An old record is never changed;
   - the profile shows the accepted text and offers the withdrawal. A withdrawal is recorded and sent to the responsible person;
   - before the withdrawal the page says what stops and what the law requires to keep. A deletion request is a separate action (T-138).

## Done when

- A Playwright test links a Telegram account against the fake issuer, sees the confirmation with the name, confirms and unlinks. Today the page does not exist.
- No channel can be switched on by a direct request without a stored consent of the current text version; the server answers 409.
- A user who withdraws consent gets no further personal message in this channel, and the record keeps both times.
- After "Disconnect" a test MCP client is refused within 60 seconds, and its refresh fails.
- A second user sees neither the clients nor the deliveries of the first one, also with a guessed id (404).
- Preferences set here change the result of a test event in the delivery table.
- axe finds no serious error at 360 px and 1440 px in all three languages, and every action works with the keyboard alone.
- A missing message key fails CI.
- The profile shows the accepted version and its time. A withdrawal has a record with both times and one notice to the responsible person. A new text version asks once more.

## Do not

- Do not show Telegram ids, tokens or push addresses.
- Do not change the rules for quiet hours or templates; they belong to T-100.
- Do not write consent wording yourself. Changes go to the file of T-047.
- Do not ask for notification permission when the page opens.
