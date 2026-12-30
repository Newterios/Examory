# T-100 People get each important message once, at the right time

Owner: Yerdaulet. Phase: 4. Depends on: T-034, T-054, T-063, T-075. Size: L. YouTrack: LMS-152.

## Goal

Module `notifications` decides who gets which message, when and through which channel. Students hear about moved lessons, deadlines, news, orders, defence places and published results once. Teachers get a weekly digest. T-101 and T-105 connect the outside channels. Requirements: FR-344 to FR-350, FR-384.

## Read

- `documentation/product/agents-and-bots.md` (section "Notifications")
- `documentation/product/requirements/channels.md` (FR-344 to FR-350)
- `documentation/architecture/services/notifications.md`
- `documentation/architecture/decisions/ADR-013-telegram-doorbell.md`
- `documentation/architecture/events-and-apis.md`

## Do

1. Work in `services/core/internal/notifications`, which grew out of `services/notifications` (#54). Keep `GET /api/notifications/v1/notifications` and the consumer group name.
2. Add tables in the schema of the module:
   - `notices`: kind, text class, target type, id and version, change set id, urgent, expires_at, params; unique by kind, target and version;
   - `recipients`: one row per person with read_at. Replace the present query with `OR` over all rows, which read all 300,000 test rows for one student in the review;
   - `preferences` (kind or course, channel, `immediate`, `daily`, `weekly`, `off`), `quiet_hours` (default 22:00 to 08:00, `Asia/Almaty`);
   - `deliveries`: unique by notice, person and channel, states `planned`, `suppressed`, `held`, `queued`, `sending`, `accepted`, `unknown`, `failed_permanent`, `expired`, `replaced`;
   - `reminder_plans`: unique by assignment, effective deadline and offset.
3. Consume `lesson.changed`, `news.published`, `news.withdrawn`, `policy.effective_changed`, `absence.excused`, `absence.excuse_revoked`, the `defence.*` events, `grade.assigned` and the released review outcome. An event `risk.reviewed` alone creates nothing. Use the names in `docs/03_architecture/events.md` if they differ.
4. Templates in Kazakh, Russian and English as files, one per kind, with declared fields and a class: public, own and harmless, doorbell. A template cannot receive a field it did not declare. Grade, request, order and released outcome share one doorbell text, "You have an update in Examory".
5. Every outside link is `/n/<random id>`, resolved after sign-in. The address, a push topic or an e-mail subject never shows the kind.
6. One change set gives one message per person with a line for each effect. Non-urgent messages wait 5 minutes (design value), and a revert in that time sends nothing.
7. Reminders: one River job per distinct effective deadline of the resolver, so an extension after an order gets its own plan. When the job fires, select everybody whose effective deadline equals this moment and who has not handed in. A job with an old deadline ends silently.
8. Quiet hours are decided by time. If the old or the new moment lies before the end of quiet hours plus a margin, send at once and without sound. A reminder that would fall into quiet hours moves to the evening before, spread from 20:30 to 21:30. Digests are spread from 07:00 to 08:00, one per person.
9. Mark cancelled lessons, changed deadlines and "your turn is next" as urgent: at least two channels in parallel. Order the queue by the time after which a message is useless.
10. A channel is a small Go interface: name, allowed classes, `Send(delivery)`. The inbox is always written and has no off switch. Write a fake channel for tests.
11. News and announcements: preview, limit per teacher and course, and a stop action. A withdrawn news item (T-051) triggers the same stop. After the stop no queued delivery leaves, sent ones become `replaced` where the channel allows it, and the inbox shows the correction.
12. Weekly teacher digest: waiting submissions, requests and defences as counts with links. For each group also missing work and the number of students near the attendance threshold (T-056), each line with a reason and a suggested step (FR-384). Leave a place for the weak topics of the group, which T-112 fills. Names appear only after sign-in. No statement about a single student and no signal.
13. API for T-102: mark as read, preferences, quiet hours, own delivery history, stop of an own announcement.

## Done when

- A test moves five deadlines of one student in one change set and finds one message with five lines. Today #54 makes one notice per published assignment and knows no change.
- The same event delivered ten times creates one delivery per person and channel.
- A student with an extension gets a reminder for the new date only; a student who handed in gets none.
- A 23:59 deadline changed at 22:30 is announced at once. A news item at 22:30 waits for the morning.
- Table tests cover quiet hours, digest, changed time zone, a deadline moved twice and a lesson cancelled 30 minutes before the start.
- Marker words for grade, reason, order number, signal and another person's name appear in no outside text, link or subject in three languages.
- After a stop in the middle of 1,000 fake deliveries no further one is sent.
- The inbox query for one student uses an index and stays under 20 ms with 300,000 rows (target, local measurement).

## Do not

- Do not call Telegram, push or mail servers here.
- Do not tell a student about a signal or an unreleased review.
- Do not store the text of messages with personal data in logs or events.
