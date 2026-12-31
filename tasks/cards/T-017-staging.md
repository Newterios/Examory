# T-017 Staging runs main with TLS, backups and one restored copy

Owner: Aitbek. Phase: 0. Depends on: T-008, T-009. Size: L. YouTrack: LMS-42.

## Goal

One command deploys a tag of `main` to the staging server: web client, HTTPS, closed admin ports, own secrets and a nightly encrypted backup. One restore is done and timed.

## Read

- `documentation/operations/platform.md` (part "What M4 staging needs now")
- `documentation/operations/runbooks.md` (part "Restore")
- `docker-compose.yml`, `gateway/nginx.conf`, `scripts/dev-env.sh`
- `services/auth/README.md` (configuration table)
- `documentation/security/private/T-017.md` (local file, ask Aitbek when it is missing)

## Do

Prepare everything in a pull request and try it on a laptop first. The deployment to the server is a separate step that needs the owner's yes. The host name, address and user of the server stay in a local file and never enter the repository.

1. `web/Dockerfile`: multi-stage, Next.js `output: "standalone"`, non-root, read-only file system. Service `web` in Compose with a health check. The value of `EXAMORY_GATEWAY_URL` is fixed at build time, on staging the browser does not need the rewrite.
2. One public origin: `/api/` goes to the services, every other path to `web`. A Next.js rewrite in front of the gateway would give all users one address and merge their rate limits.
3. Move the `location` blocks of `gateway/nginx.conf` into `gateway/routes.conf`, included by the local file and by the new `gateway/nginx.staging.conf`, so the routes cannot drift. Mount the folder in place of the single file.
4. Location `/` needs its own headers, because the gateway sends `default-src 'none'`. Set for pages: `default-src 'self'`, `script-src 'self' 'unsafe-inline'`, `style-src 'self' 'unsafe-inline'`, `connect-src 'self'`, `frame-ancestors 'none'`, plus `nosniff` and `Referrer-Policy`. The strict policy with nonces is T-038.
5. TLS ends in nginx itself: port 80 only answers the ACME challenge and redirects, port 443 has TLS 1.2 and 1.3 and HSTS. A small ACME container renews the certificate, nginx reloads daily. No proxy stands in front, so `$remote_addr` is the real client and no `real_ip` rule is needed.
6. `docker-compose.staging.yml`: `AUTH_DEV_MODE: "false"`, `AUTH_JWT_SIGNING_KEY` required, `QUIZZES_SIM_CLOCK: disabled`, the campus variables of #69, trusted proxies limited to the Compose network, memory limits. Never use `docker-compose.research.yml` here. Kafka UI, MongoDB and MinIO are not started. Databases, Kafka and Redis have no published port or only loopback.
7. Secrets: extend `scripts/dev-env.sh` with a staging mode that writes a separate `.env` with mode 600. After the first sign-in the bootstrap password is removed from it.
8. Model: `make anomaly-model` with a private umask creates a folder that user 10001 in the container cannot read. Set 755 on the folder and 644 on the file in the target, and pin the SHA-256.
9. `scripts/deploy-staging.sh <tag>`: refuses a name that is not a tag contained in `origin/main`, takes a backup, checks out the tag, runs `docker compose config -q`, starts with `--build --wait`, runs a smoke test (login page, `/gateway/health`, 401 without a token, 404 for `/api/quizzes/readyz`), prints tag and commit. An older tag is the way back. Migrations go only forward, so the runbook says when a restore is needed.
10. `scripts/backup.sh`, nightly by a timer: `pg_dump -Fc` for each service database and the roles, one archive, encrypted with a public key whose private part is not on the server, copied to a second place in Kazakhstan that the owner names. Files older than 30 days are deleted. A failed run is visible in the smoke test.
11. `scripts/restore.sh <file>`: restores into a separate Compose project with empty volumes, compares row counts and a checksum per table with a list written by the backup, and prints the duration. Do it once and write date, size, duration and result into `documentation/operations/runbooks.md`.
12. Say in the runbook what is not restored: Redis (everybody signs in again) and Kafka (events after the dump are lost, the outbox shows what was already sent).

## Done when

- `docker compose -f docker-compose.yml -f docker-compose.staging.yml config -q` passes in CI. Today the overlay does not exist.
- A laptop run of the overlay with a local certificate serves login over HTTPS, and the refresh cookie has `Secure`, `HttpOnly` and `SameSite=Strict`.
- A request with `X-Sim-Time` sent straight to `quizzes` gets 400 `simulation_disabled`.
- The deploy script refuses a branch name and a tag outside `main`.
- After the owner's yes: a port scan from outside finds only 80, 443 and SSH, and the running commit equals the tag.
- The restore is recorded: at most 4 hours (target NFR-13), all counts equal, backup younger than 24 hours.

## Do not

- No real student or teacher data on staging. Only the seed of T-016.
- No Kubernetes and no registry pipeline here, that is T-046.
- No server address, user name or secret in a commit, log or pull request.
- Do not deploy, buy or change DNS without the owner's yes in the chat.
