# T-131 Loss of one node loses no answer or grade

Owner: Aitbek. Phase: 6. Depends on: T-046. Size: L. YouTrack: LMS-179.

## Goal

PostgreSQL, Kafka and Valkey run under operators in the cluster, and a test that kills the primary and a broker during load finds every acknowledged answer and grade again. The hosting decision is written down with its options.

## Read

- `documentation/operations/platform.md` (versions, recovery targets, open hosting question)
- `documentation/architecture/data.md` (list of PostgreSQL clusters, ownership, failure table)
- `documentation/architecture/decisions/ADR-017-kubernetes-gitops.md`
- `documentation/security/grade-ledger.md` (section Operation: loss after a crash is none)
- `services/platform/README.md` (relay and migrator hold session locks)
- `deploy/kafka/create-topics.sh` (present topics and partitions)

## Do

1. Write the hosting decision as the next free ADR. Options: server rooms or buildings of the university, a provider in Kazakhstan with three zones confirmed in writing, one site with three nodes. Known facts: Yandex Cloud describes one data centre in Kazakhstan, VK Cloud has two zones, no place with three failure domains is confirmed. Give cost, latency between nodes, who runs it, and what is still unanswered. Order nothing.
2. Use the name "survives the loss of one node" everywhere until three zones are confirmed. Racks or nodes in one building are not called zones.
3. Add the operators to the deployment folder of T-046, one owner and one upgrade date per product. Researched versions of 28 December 2026: CloudNativePG 1.31.0 with PostgreSQL 18.7, Strimzi 1.4.0 with Kafka 4.3.2, Valkey 9.2.2 with its official chart. Check them again on the day.
4. PostgreSQL: the clusters of `documentation/architecture/data.md` (core, exam, gradebook, integrity-review, identity, support). Three instances each in production. In k3d three instances for exam and gradebook, one for the rest. Spread instances over nodes with anti-affinity.
5. For exam and gradebook set quorum synchronous replication with `dataDurability: required`. A commit is acknowledged only after a second node has it. When no standby is left, writes stop. Show this state to the client as "not saved", never as success.
6. Keep the owner, migrator and runtime roles of T-030. Add PgBouncer only for request traffic. The outbox relay (`services/platform/outbox/relay.go`) and the migrator use a direct connection, because transaction pooling breaks their advisory locks. Add a test that fails when the relay runs through the pooler.
7. Kafka: three brokers, replication factor 3, `min.insync.replicas` 2, automatic topic creation off, one user per service with the rights of T-032. Set final partitions before real data: 24 for `lms.quizzes`, 12 for the others (design values), because later changes move keys.
8. Valkey holds only data that may be lost: rate limits, short caches, presence. Prove it: stop Valkey during an attempt, the student stays signed in and saves answers.
9. Write the test as one command: a load client saves answers and appends grades and keeps its own journal of every acknowledged write. During the run delete the primary pod of exam, then of gradebook, then one broker, then drain one node.
10. After each kill compare the journal with the database and with the events in Kafka by id and hash. Record the time until the next successful write.
11. Update `documentation/operations/platform.md` and the sections Broker down and Database down in `documentation/operations/runbooks.md` with commands that were really run.

## Done when

- The failover command runs on k3d and reports zero acknowledged answers and zero acknowledged ledger entries missing after each kill. It fails today, because no branch has replicas.
- With all standbys stopped, a grade append returns an error and no row, and it works again when a standby is back.
- The report gives the measured recovery time next to the target of 60 s, with commit and hardware. A missed target is written as missed.
- The relay delivers all pending outbox rows in key order after a failover, with no `event_id` applied twice.
- Loss of one broker stops neither producers nor consumers.
- Each service can log in only to its own database and only as its own Kafka user (one negative test per service).
- The hosting ADR is reviewed by all three members and says which answers are missing.

## Do not

- Do not rent servers, order a cluster or create provider accounts. This needs the owner's yes.
- Do not promise survival of a site loss. Backups and restore are T-144.
- Do not stretch one database cluster over two cities.
- Do not add a second message broker, a distributed SQL store or a new cache.
- Do not weaken synchronous replication to make a latency number look better.
