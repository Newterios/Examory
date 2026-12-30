# T-105 Messages arrive by web push and e-mail when Telegram is down

Owner: Syrym. Phase: 4. Depends on: T-070, T-100. Size: L. YouTrack: LMS-156.

## Goal

A student or teacher gets important messages by web push and e-mail without any use of Telegram. Urgent messages go through at least two channels at the same time, so an outage of one of them hides nothing. Teachers have a channel even while the bot is closed for staff. Requirements: FR-337, FR-344, FR-349.

## Read

- `documentation/product/agents-and-bots.md` (section "Notifications")
- `documentation/architecture/decisions/ADR-013-telegram-doorbell.md`
- `documentation/architecture/services/notifications.md`
- `documentation/product/requirements/channels.md` (FR-337, FR-344, FR-349)
- `documentation/web/architecture.md`

## Do

1. Write two adapters for the channel interface of T-100 in `services/core/internal/notifications`: `push` and `email`. Each runs its own River queue, so a slow mail server does not hold push.
2. Web push with `SherClockHolmes/webpush-go` (v1.4.0 when checked) and VAPID keys from the secret store:
   - table `push_subscriptions`: user, hash of the address, encrypted address and keys, browser label, created_at, last_ok_at;
   - set `TTL` to the time after which the message is useless, `Urgency` by the class, and `Topic` as a random value of at most 32 characters that is the same for a message and its replacement;
   - 404 and 410 delete the subscription. 429 and 5xx wait as the answer says.
3. The address of a subscription comes from the browser, so treat it as untrusted: HTTPS only, public addresses only, checked when connecting, no redirects, short timeout. Refuse private, loopback and link-local targets.
4. Service worker in `web/apps/app`: shows the title and text from the message and opens `/n/<id>`. It stores no message, caches no signed-in page and answers no API request. A visible notification is shown for every push.
5. Ask for permission only from a click. T-102 builds the settings screen; until then a simple page for testing is enough.
6. E-mail with `wneessen/go-mail` over SMTP with TLS from a domain of the project. Settings by environment: server, port, sender. In Compose use a local mail catcher and send nothing outside.
7. Templates: short HTML and plain text, language of the user, colours from `web/packages/tokens`, no remote pictures and no tracking. Subject and text follow the class rules of T-100. Links use `/n/<id>`.
8. Digests carry `List-Unsubscribe` and `List-Unsubscribe-Post`, so one click ends this kind of message. The address in it holds a random value for this purpose only. Urgent messages have a link to the settings.
9. Failures: 5xx after the recipient command or a bounce marks the address as `dead`, stops this channel for the user and writes a notice to the inbox. 4xx is repeated with growing pauses until the message is useless. Read bounces from an own return address.
10. Every attempt changes the delivery state of T-100. A timeout after the data was sent becomes `unknown` and is repeated only for urgent messages.
11. Urgent kinds (cancelled lesson, changed deadline, "your turn is next") go to all channels that the user has switched on, in parallel. Do not wait for a failure of Telegram: its server can accept a message that nobody receives.
12. Operator action "channel impaired" for `telegram`, `push` or `email`, with reason, time and audit record. While it is set, urgent messages skip the wait for this channel and other switched-on channels take them; digests do not move, so no wave hits the mail server.
13. Pace mail: a limit per minute that grows over the first weeks, spread digests. Write the DNS entries (SPF, DKIM, DMARC) and the request to the university mail administrators as text for the owner. Buying a domain or a mail service needs the owner's yes.
14. Metrics by channel: queued, accepted, failed, age of the oldest urgent message. Add an alert row to `observability.md` and a short part "Channel down" to `runbooks.md`.

## Done when

- With the fake Telegram accepting every message and delivering none, a cancelled lesson still reaches the test browser and the mail catcher. Today only the inbox of #54 exists.
- A stopped mail server does not delay push, and a stopped push server does not delay mail.
- A subscription that answers 410 is deleted after one attempt. A bounced address is off, and the user sees the notice in the inbox.
- Subscriptions with a private, loopback or link-local address are refused at saving and at sending.
- Marker words for grade, reason, signal and a foreign name appear in no push body, topic, subject, header or mail text in three languages.
- One click on the unsubscribe address stops the digest, works without sign-in and changes nothing else.
- The same delivery handed over five times gives one message.
- "Channel impaired" for Telegram moves no digest and is visible in the audit.

## Do not

- Do not send as an address of the university domain.
- Do not add a hosted notification platform or a script of a push provider.
- Do not use the inbox state as proof that a push or mail was read.
- Do not send mail to real people from a test.
