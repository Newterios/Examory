# T-030 Current pinned images, Compose profiles and separate database roles

Owner: Aitbek. Phase: 1. Depends on: T-003, T-008, T-018. Size: L. YouTrack: LMS-79.

## Goal

A new laptop runs the parts it needs with one documented command, and a doctor command says what is missing. All base images are current and pinned by digest. In every service database the owner, the migrator and the runtime are three different roles, and the runtime role cannot change or empty grades, reviews or audit rows.

## Read

- `documentation/operations/platform.md` (versions, laptop, secrets)
- `documentation/architecture/data.md` (which database belongs to whom)
- `docker-compose.yml`
- `deploy/postgres/init-databases.sh`
- `services/platform/migrate/migrate.go`
- `services/grading/internal/adapters/postgres/migrations/0001_init.sql`
- `documentation/security/private/T-030.md` (local file, ask Aitbek when it is missing)

## Do

1. Update the images. Versions of the research of 28 December 2026, take the newest patch on the day and write `name:version@sha256:...`:

   | Today | New |
   |---|---|
   | `postgres:16-alpine` | PostgreSQL 18.7 |
   | `apache/kafka:3.8.0` | Kafka 4.3.2 |
   | `redis:7-alpine` | Valkey 9.2.2 |
   | `nginxinc/nginx-unprivileged:1.28-alpine` | `nginx:1.30.9-alpine`, run as uid 101 with a read-only root |
   | `provectuslabs/kafka-ui:v0.7.2` | `kafbat/kafka-ui` 1.5.1 |

   Keep the network name `redis` and the variables `*_REDIS_ADDR`, so no service changes for Valkey. `mongo:7` stays, only in the profile `analytics`, until T-110 removes it.
2. The PostgreSQL 18 image keeps its data in another directory than 16, so the volume mount changes. Write `make dev-db-upgrade`: dump the old volume with the old image, restore into a new volume, compare row counts per table. It never deletes the old volume; it prints the command for that.
3. Change `init-databases.sh`. For each database `<name>` create `<name>_owner` (NOLOGIN, owns database and schema), `<name>_migrator` (LOGIN, may `SET ROLE` to the owner) and keep `<name>_svc` as the runtime login without ownership. For an existing volume use `REASSIGN OWNED`. The script stays idempotent. Add `<NAME>_MIGRATOR_DB_PASSWORD` to both branches of `scripts/dev-env.sh` and to `.env.example`.
4. Take migrations out of the service start (`migrate.Up` in `cmd/*/main.go` of auth, courses, quizzes, grading, files, assignments and notifications). Give each binary a subcommand `migrate` that uses the migrator role, run it as a one-shot Compose service, and let the service only compare the schema version at start and stop with a clear message when it is old. A service that is still in an open pull request gets the same change when it is merged; list it in the final report. Do the same for `migrate()` in `ml/service/store.py` and the `CREATE TABLE` block in `ml/integrity_service/store.py`.
5. Grant per table, in a new migration of each service. Append-only tables get SELECT and INSERT only: `grade_revisions`, `reviews`, `rejected_events` and `audit_log` in grading, `audit_log` in auth, `answer_log` and `attempt_finalizations` in quizzes. On `risks` the runtime may UPDATE `status` and `version` only. `outbox` needs UPDATE and DELETE for the relay and its clean-up. No default grant for new tables: a forgotten grant must fail in a test.
6. Add a `BEFORE TRUNCATE` statement trigger to the append-only tables. Applied migration files are never edited, add the next number.
7. Extend `services/platform/testpg` so that a test can open a connection with the real runtime role after the migrations ran as migrator.
8. Compose profiles: `core` (auth, courses, assignments, files, notifications, grading, gateway), `exam` (quizzes, event-collector), `ml` (both scorers), `analytics`. Stores start with any profile. Update `make m4`, `make e2e`, `make infra` and CI to name their profiles. Give each container a memory limit and record the measured memory per profile in `documentation/operations/platform.md`.
9. Add `mise.toml` with the versions of Go, Node.js, Python and the CLI tools, and `make doctor` (`scripts/doctor.mjs`). It checks Docker and Compose, free ports, free memory, missing keys in `.env` against `.env.example` (names only, never values), a volume of the old PostgreSQL and tool versions. One line per problem with the command that fixes it. Exit code 1 when something is wrong.
10. Correct `README.md`, `documentation/engineering/commands.md` and `documentation/engineering/gotchas.md`.

## Done when

- Logged in as `grading_svc`, `TRUNCATE audit_log`, `UPDATE grade_revisions`, `DELETE FROM reviews`, `ALTER TABLE grade_revisions DISABLE TRIGGER USER` and `CREATE TABLE x()` all fail with the error code 42501. The state before the change is in the private note.
- The same test runs for every append-only table of step 5 with the runtime role of its service.
- `grep "image:" docker-compose*.yml` shows a digest on every third-party image.
- `make dev-db-upgrade` moves a volume filled by the old Compose file, and the counts match. A second run changes nothing.
- A service started against an old schema stops with a message that names the missing migration.
- `make integration`, `make m4 && make e2e` and the rate-limit tests pass on the new images in CI.
- Each profile starts alone from a fresh clone after `make dev-env`, and `make doctor` returns 0. With port 5432 taken it returns 1 and names the port.

## Do not

- No replicas, operators or backups here; that is T-131 and T-144.
- Kafka accounts and encryption are T-032.
- Do not delete a developer's volume and do not print a secret.
- Do not touch `ml/anomaly/`.
