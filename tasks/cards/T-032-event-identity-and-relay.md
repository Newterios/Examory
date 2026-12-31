# T-032 Each service has its own Kafka identity and one failing key cannot stop the outbox

Owner: Aitbek. Phase: 1. Depends on: T-030. Size: L. YouTrack: LMS-81.

## Goal

Kafka accepts only encrypted connections of known services, and each service may write only its own topics. A container of ML, the defence queue, the bot or MCP cannot forge a grade or a review. One key that cannot be published no longer stops the events of all others.

## Read

- `documentation/architecture/events-and-apis.md` (topics and rules)
- `documentation/security/invariants.md` (INV-02, INV-28, INV-29)
- `services/platform/outbox/relay.go`
- `services/platform/kafkax/kafkax.go`
- `services/platform/consumer/consumer.go`
- `deploy/kafka/create-topics.sh`
- `documentation/security/private/T-032.md` (local file, ask Aitbek when it is missing); its tests belong to "Done when"

## Do

1. Write `deploy/kafka/topics.yaml` as the only list of topics: name, partitions, retention, writers, readers with their consumer groups. Generate the commands of `create-topics.sh` and the access rules from it. Partitions are final now, because a later change moves keys: 24 for `lms.quizzes`, 12 for the others. One copy on the laptop, three in a cluster. Developer volumes get new topics; print this in `make doctor`.
2. Switch automatic topic creation off in Compose (`KAFKA_AUTO_CREATE_TOPICS_ENABLE` is `"true"` today) and remove `AllowAutoTopicCreation` from `kafkax.Config` and its callers.
3. Replace the PLAINTEXT listeners by TLS with client certificates. `scripts/dev-env.sh` creates a development authority and one certificate per service in a folder that git ignores. The certificate name is the Kafka user. Turn on the `StandardAuthorizer` with `allow.everyone.if.no.acl.found=false`. The only super user is the one-shot `kafka-init`.
4. Rights from the code of today. Everything else is refused. A service that is not on main yet gets its row and certificate now, so its merge needs no change here:

   | Service | Writes | Reads |
   |---|---|---|
   | auth | `lms.users` | |
   | courses | `lms.courses` | |
   | assignments | `lms.courses`, `lms.submissions` | |
   | files | `lms.submissions` | |
   | quizzes | `lms.quizzes` | |
   | event-collector | `lms.exams`, `lms.exam_telemetry` | |
   | grading | `lms.grades` | `lms.quizzes`, `ai.risk` |
   | notifications | | `lms.courses`, `lms.submissions`, `lms.quizzes`, `lms.grades` |
   | anomaly-scorer | `ai.risk` | `lms.quizzes` |
   | reference worker of #53 | | `lms.quizzes`, `lms.grades` |
   | integrity-scorer | `ai.risk` | `lms.submissions` |
   | analytics | | the topics it subscribes to |

   Two writers on `lms.courses` and `lms.submissions` are a known exception until T-034; write it into the file. Kafka UI gets a read-only user and stays on 127.0.0.1.
5. Pass the certificate paths through the platform configuration: `kafkax.Config`, `ml/service/kafka_io.py`, `ml/integrity_service/__main__.py`, `analytics/src/consumer/kafkaConsumer.ts`, the integration tests (`IT_KAFKA_*`) and CI. A service without a certificate stops at start with the name of the missing setting.
6. Repair the relay. Today `Pending` takes the first 100 unpublished rows, so 100 waiting rows of one failing key fill the batch: in the review 0 of 50 healthy rows were delivered. Add a migration `0002` with `next_attempt_at`. `MarkFailed` sets it with the capped backoff. `Pending` leaves out every row whose topic and key has an older unpublished row still in backoff, so order inside a key holds.
7. `loop` sleeps after any error, also when other rows were published. Back off as a whole only when nothing in the batch succeeded.
8. Wake the relay at once: `outbox.Enqueue` sends `NOTIFY` inside the transaction, the relay waits with `LISTEN` on its own connection, and polling stays as the fallback. The session lock needs a direct connection, never a transaction pooler; say so in the README.
9. Metrics on the internal port of each service: unpublished rows, age of the oldest row, keys in backoff, publish errors, consumer lag, rejected events. The gateway answers 404 for this path. A row that can never be sent (for example too large) is not skipped; it shows as a blocked key.
10. Parked events: a consumer writes an event it cannot use to `<group>.dlq` with the reason and the original headers, and commits only after this write is confirmed. A database outage never counts as a bad event (fixed in T-006, keep its test). Add a small command that sends parked events again to one group.

## Done when

- A test with 100 rows of a failing key and 50 rows of healthy keys delivers all 50 in one cycle and keeps the order inside every key. Today it delivers none.
- For every service certificate a test tries to publish on every topic. Only the pairs of the table succeed; `anomaly-scorer`, `integrity-scorer` and `notifications` are refused on `lms.grades`.
- A client without a certificate and a client on the old plaintext port get no connection.
- A committed event reaches the topic without waiting for the poll interval, shown with an interval of 60 s in the test.
- Killing the active relay during publishing loses no event and keeps the order per key.
- A parked event can be replayed, and a second replay has no second effect.
- `make integration`, `make m4 && make e2e` pass with TLS on.

## Do not

- No PostgreSQL TLS and no certificates for HTTP calls between services here; the identity for HTTP is T-039, the cluster part is T-131.
- No Debezium. The trigger is a publishing lag p99 above 1 s after sharding.
- No SPIRE or service mesh.
- Do not commit a key or certificate.
