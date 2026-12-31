# Runbooks

Read this when something is broken, or the day before an exam. Each section has a line on what works today. "Today" means the Compose stack of open pull request #31. "Planned" steps need tools that do not exist yet.

For every incident:

1. Write down the time and what users see. One person leads, one person writes.
2. Protect the running exam first, then grades, then everything else.
3. Do not delete logs, rows or volumes. Copy before you change.
4. Deploys and messages to people outside the team need the owner's yes.
5. Afterwards write a history entry with cause, effect, times and one task that prevents a repeat. No names, no secrets.

First look (today):

```bash
docker compose ps
docker compose logs --since 15m auth quizzes grading gateway
```

## Exam day

Status: planned. The exam calendar, scaling, freeze and dashboards do not exist. For the M4 demo use the lines marked M4.

| When | Step |
|---|---|
| Day before | Run the synthetic exam of the planned size. M4: `make e2e` on the staging commit |
| Day before | Check the freeze, the last restore, free disk and the campus address ranges |
| Day before | Rehearse the direct path when the app is behind Cloudflare |
| 60 minutes before | Papers prepared, attempts created, encrypted papers offered for download |
| 30 minutes before | Students sign in early. This removes the login peak from the start |
| 20 minutes before | Pods, replicas and judge slots ready. If something is missing, tell the teacher now |
| Start | Watch "Exam now": open time, save time, errors, 429 |
| During | No deploys and no configuration changes. One person watches, one answers teachers |
| End | Queued answers arrive, attempts are final, risk signals wait for the peer window |
| After | Lift the freeze, list interruptions for the teacher, write the numbers down |

If students are affected:

| What you see | Do |
|---|---|
| Many 429 from one address | The campus shares one address. Raise the campus limit, never switch limits off. Today: `AUTH_CAMPUS_CIDRS` and `AUTH_CAMPUS_LOGIN_FAILURES` in `.env` (#69), then `docker compose up -d auth` (a plain restart keeps the old values) and read its first log line. When every user has the same address, a proxy in front of nginx is missing in `set_real_ip_from` |
| Saves are slow | Shed load in this order: analytics and exports, MCP and bot, browsing, uploads. Answers are last |
| The exam service is down | Students keep the page open. The planned client stores answers on the device. The web client of #64 keeps them only in memory, so nobody reloads |
| Cloudflare is down | Two named people set the mode `direct` at the origin. Campus DNS leads to the direct listener. See [edge.md](edge.md) |
| A student's computer died | Sign in on another one and open the attempt. Everything the server confirmed is there |
| Redis is lost (today) | Restart it and keep its volume. Refresh tokens live there, so without it everybody signs in again within 10 minutes |
| Time was lost, or the database moved near the end | Record one incident: interval, affected attempts, reason, approving person. All affected students get the same extension. It is never a risk signal |

## Broker down

Effect: students can work. Services keep state and events in PostgreSQL, the relay sends them later in the right order. Signals, analytics and notifications are late.

1. Check that answers are still saved. If they are, there is no reason to touch the exam services.
2. Today: `docker compose ps kafka`, then `docker compose logs --tail 200 kafka`. Look for a full disk first.
3. Restart the broker: `docker compose restart kafka`. Never remove its volume.
4. Watch the backlog shrink. Run this for `auth`, `quizzes` and `grading`:

```bash
docker compose exec postgres psql -U examory -d quizzes -c \
  "SELECT count(*), min(created_at) FROM outbox WHERE published_at IS NULL"
```

5. Check that consumers caught up:

```bash
docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server kafka:19092 --describe --group grading
```

6. Look at `rejected_events` in the database `grading`. A repaired event is sent again, not edited.

Planned: three brokers, so the loss of one needs no action. Two lost brokers stop the relay, and the steps above apply. A dead-letter topic with a replay tool replaces step 6.

## Database down

Effect: the services of that database stop. Today one PostgreSQL server holds all databases, so everything stops.

1. Today: `docker compose ps postgres`, `docker compose logs --tail 200 postgres`. Check disk space before a restart.
2. `docker compose restart postgres`. Services reconnect by themselves. Check `docker compose ps` until all are healthy.
3. If PostgreSQL reports damaged files, stop. Copy the volume and go to [Restore](#restore).
4. Consumers wait for the database and continue by themselves, also after hours: no event is skipped. Check that `grading` logs no more "event processing failed; retrying". Only after a [restore](#restore) from a backup, when the database is older than the consumer position, send the period again. Events that were already handled are skipped by their id.

```bash
docker compose stop grading
docker compose exec kafka /opt/kafka/bin/kafka-consumer-groups.sh \
  --bootstrap-server kafka:19092 --group grading --topic ai.risk --topic lms.quizzes \
  --reset-offsets --to-datetime <start of the outage, UTC, 2027-01-31T09:00:00.000> --execute
docker compose start grading
```

The two Kafka commands on this page were written from the Compose file and were not run yet.

5. Compare attempts, answers and submissions of the period with the gateway log. Missing answers go to the teacher as an interruption.

Planned: CloudNativePG moves the primary in at most 60 s (target). A person acts only when no standby is left. Then writes stop on purpose, because a confirmed answer must exist on two nodes.

## Leaked secret

A secret in a commit, log, chat or screenshot counts as leaked, even when it was removed a minute later. Order: replace it, then look for misuse, then clean up. A new value in `.env` reaches a container only through `docker compose up -d <service>`. `docker compose restart` keeps the old value.

| Secret | Replace | Effect |
|---|---|---|
| Database password of a service | new value in `.env`, `docker compose up -d postgres-init <service>` | the init job sets the new password, the service restarts |
| PostgreSQL superuser | `ALTER ROLE examory PASSWORD` in psql, then the same value in `.env` | changing `.env` alone does not change an existing volume |
| `AUTH_JWT_SIGNING_KEY` | new seed (`openssl rand -base64 32`), start `auth` again, then restart `quizzes`, `grading` and other services that cache keys | access tokens stop working, browsers refresh. Do not list the old key in `AUTH_JWT_EXTRA_PUBLIC_KEYS`: that is only for a planned rotation |
| Redis password | new value in `.env`, start Redis and the services again | short pause of limits and sessions |
| Internal service token, Garage keys | new value in `.env`, start both sides again. Garage also needs its init job | short errors between the two services |
| Bootstrap admin password | change the account, remove the variable | none |
| Telegram bot token (planned) | revoke it at BotFather, then set the webhook again | messages wait in the queue |
| Cloudflare token (planned) | delete the token, check DNS and rules against OpenTofu | none for users |

Afterwards:

1. Read the audit log and access log from the time of the leak. For the signing key check every grade and role change in that period.
2. Tell the owner. If personal data was reachable, the owner and the university decide about the legal notice, see [privacy.md](../security/privacy.md).
3. Do not rewrite published history to hide the leak. The replaced value is worthless.
4. Describe the hole in public only after it is closed.

Planned: OpenBao gives short-lived credentials, so most rows become "end the lease".

## Wrong grade

A grade is never changed in the database, also not by an administrator.

Today (open pull request #56): the teacher sends the new value with a reason to the grade route of the attempt. The service adds a revision and keeps the old one. The history route shows both.

Planned ([grade-ledger.md](../security/grade-ledger.md)):

1. Teacher or student reports the entry. The teacher opens its history.
2. Mistake of a person: the teacher makes a correction with a reason and confirms it with a passkey. After publication a second person confirms too. The student is told.
3. Wrong formula or rubric: stop publishing for this course. Prepare the corrections as one draft with a difference per student. The teacher checks and signs it. Nothing is recalculated silently.
4. An entry nobody made, or a failed ledger check: treat it as an attack. Close the grade-write route, keep reading open, copy the database, compare with the checkpoints outside the platform, find the first bad entry.
5. Repair by new entries. The chain is never rewritten.

## Restore

Status: planned. No branch has backup code, so today a lost volume is lost data. Before the M4 demo the staging server needs at least a nightly `pg_dumpall` that is encrypted and copied to another machine in Kazakhstan.

1. Decide the point in time. Restore beside the old data, never over it.
2. Stop writers: gateway first, then services. Keep Kafka running.
3. Restore into an empty PostgreSQL and start one service against it to run its migration check.
4. Compare: row counts, hash of a sample of answers and grades, the last ledger checkpoint.
5. Apply the deletions made after the backup again. A deleted person stays deleted.
6. Move the consumer groups back to a time before the backup, as in [Database down](#database-down). Kafka still holds newer events, and known ids are skipped.
7. Check that the files named in the database exist in storage with the same digest.
8. Open the gateway. Tell teachers which period may miss data.
9. Record the measured RPO and RTO. The approved limits are 24 h and 4 h (NFR-13), the targets are in [platform.md](platform.md).

Planned: a weekly automatic restore into an empty namespace does steps 3, 4, 5 and 9 and raises an alert when one of them fails.
