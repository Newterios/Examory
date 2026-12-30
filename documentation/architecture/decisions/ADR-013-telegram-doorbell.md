# ADR-013: Telegram as a doorbell

Read this when you write a notification, a bot command or anything that uses the bot token.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Open pull request #54 has an in-app inbox for students and no other channel.

## Context

Students read Telegram more often than an LMS (assumption of the team, no measurement). Telegram keeps data outside Kazakhstan. A message can be seen on a locked screen or in a screenshot. Users in several regions of Kazakhstan reported a failure on 13 August 2026, so the channel can also be missing when it matters.

## Decision

- The service `telegram` is the only holder of the bot token.
- A message says that something changed and links to Examory. It never contains a grade, a reason, a medical fact, a risk signal or data of another person.
- The link uses a random notice id that is resolved after sign-in, so the address reveals nothing.
- The in-app inbox is always written. Telegram, web push and e-mail are extra channels that the user turns on.
- Linking an account starts and ends in a signed-in web session. An account that is linked elsewhere is refused.
- Teacher functions stay off until the university confirms in writing that staff may use Telegram for work.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Full content in the message | Personal data on foreign servers and on locked screens |
| Files, such as a certificate, sent to the bot | The file is stored abroad before Examory sees it |
| Telegram as the only channel | It can fail while its API still accepts messages |
| Each service sends its own messages | The token would be in many places, and the shared limit could not be kept |
| A ready notification platform (Novu) | One more platform with personal data; audience rules are specific to courses |
| Mini App as a second full client | Every screen would be built and tested twice. It stays limited to the defence queue |

## Consequences

- The student needs one more tap to see a result.
- Telegram allows [about 30 messages per second](https://core.telegram.org/bots/faq) for bulk sending. At 25 per second, 5,000 people take about 200 seconds, so urgent notices go first.
- The API has no idempotency key that we found. A timeout is stored as "unknown", and an urgent message may arrive twice.
- A leaked bot token could lead users to a false page. A switch must stop the Mini App sign-in and the bot at once.
- Consent text, unlinking and deletion of Telegram ids are part of the first version.

## When to revisit

When the university names an official messenger or answers the staff question.

Related: [agents-and-bots.md](../../product/agents-and-bots.md), [privacy.md](../../security/privacy.md).
