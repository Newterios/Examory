# Platform: cluster, stores, releases

Read this when you change infrastructure, choose a version, deploy, or prepare an environment. Decisions behind it: ADR 001, 003, 014, 015, 017 and 023 in [decisions](../architecture/decisions/README.md). Cloudflare is in [edge.md](edge.md), signals and alerts in [observability.md](observability.md), incidents in [runbooks.md](runbooks.md).

## State on 28 December 2026

| Part | State |
|---|---|
| Compose file with PostgreSQL 16, MongoDB 7, Redis 7, Kafka 3.8.0, Kafka UI, MinIO | on main, infrastructure only |
| Service images, nginx gateway, `make` targets, integration tests in CI | in open pull request #31 |
| Garage instead of MinIO | in open pull request #71 |
| Images of courses, files, assignments, event collector, notifications, text worker | in open pull requests #43, #58, #59, #49, #54, #48 |
| Image and Compose service for the web client and for analytics in Compose | missing on every branch (analytics has a Dockerfile in #67) |
| Kubernetes, GitOps, backups, TLS, signed images | planned, no code |

## Environments

| Environment | Runs on | Stores | Data | State |
|---|---|---|---|---|
| Laptop | Docker Compose, one copy of each part | PostgreSQL, Redis, Kafka, Garage in containers | synthetic | works with #31 |
| CI | GitHub Actions with the same Compose file | throwaway | synthetic | works with #31 |
| k3d in CI | small Kubernetes in Docker | the operators of production, one copy | synthetic | planned |
| Staging | M4: one existing server with Compose. Later: a small cluster | own secrets, own database | synthetic | planned |
| Production | Kubernetes in Kazakhstan, three failure domains | replicated, see below | real, after legal approval | planned |

One rule holds everywhere: the same image runs on the laptop and in production. Kubernetes adds copies, operators and policy. It adds no different code.

## What M4 staging needs now

The demo of 31 January 2027 uses one server and Compose. The cluster is not a condition for it. Tasks are on the board.

| Need | Why |
|---|---|
| #31, #69 and the course and web pull requests are merged in the order of `tasks/merge-order.txt` | staging runs a tagged commit of `main`, never a branch |
| A Compose overlay for staging | the base file sets `AUTH_DEV_MODE` to `true`, which is for development. Staging needs `false` and a signing key |
| TLS on the gateway | `gateway/nginx.conf` has plain HTTP only, and the login cookie is `Secure` |
| One public origin: `/api/` to the gateway, all other paths to the web client | a Next.js rewrite in front of the gateway gives all users one address, and all limits collapse into one |
| An image for the web client | #63 to #66 contain none, and the gateway address is fixed at build time |
| `AUTH_CAMPUS_CIDRS` with the public address of the university in `.env` | without it 10 wrong passwords in a minute stop new logins for everybody behind that address. Compose passes it and the two limits to `auth` (#69), and `auth` logs the active values at start |
| `set_real_ip_from` in `gateway/nginx.conf` when a load balancer or CDN stands in front | the gateway uses the address of the direct connection. Without the setting all users share one counter. Name exactly the address that nginx logs for that proxy, see [auth README](../../services/auth/README.md) |
| Start without the research overlay | `make m4` turns on the simulation clock and opens port 8001. Only the replay study needs that |
| Own `.env` with mode 600, bootstrap admin password removed after the first login | staging never shares secrets with a laptop |
| Newer base images, pinned by digest | Kafka 3.8.0 is no longer a [supported release](https://kafka.apache.org/community/downloads/), MinIO is archived (replaced in #71) |
| Nightly dump and one recorded restore | NFR-13 asks for a staging restore, no branch has one |
| Memory and CPU of the whole stack, measured | the fit on the present server was never measured |

Kafka UI, databases and Garage stay on the loopback address of the server.

## Target cluster (planned)

```mermaid
flowchart LR
  U[Browser, bot, CLI, agent] --> GW[Envoy Gateway]
  GW --> EX[exam pool]
  GW --> GEN[general pool: core, web, identity, others]
  GW --> GB[gradebook]
  EX --> PG[(PostgreSQL clusters)]
  GEN --> PG
  GB --> PG
  PG --> K[(Kafka)]
  K --> ML[ML and analytics]
  GEN --> S3[(Object storage)]
  S3 --> SB[file sandbox pool]
  J[judge-node hosts] -- dial out --> GEN
```

Arrows from PostgreSQL to Kafka are the outbox relay of each service.

| Part | Choice | Version in the research of 28 Dec 2026 | Reason |
|---|---|---|---|
| Kubernetes | three control-plane nodes in three failure domains | 1.36.8 | newest line inside the test ranges of [Cilium](https://docs.cilium.io/en/stable/network/kubernetes/compatibility/) and [KEDA](https://keda.sh/docs/2.21/operate/cluster/). It [ends on 28 June 2027](https://endoflife.date/kubernetes) |
| Gateway | Envoy Gateway in the cluster, nginx on the laptop, both generated from one route file | 1.10.1 | limits, token checks and load shedding are API objects |
| Network | Cilium, everything denied unless listed | 1.20.6 | a service reaches only the listed peers |
| PostgreSQL | CloudNativePG, separate clusters as listed in [data.md](../architecture/data.md), three instances each | PostgreSQL 18.7, operator 1.31.0 | one failure does not stop everything, and grades share nothing with signals |
| Kafka | Strimzi, three brokers, replication factor 3, `min.insync.replicas` 2 | Kafka 4.3.2, Strimzi 1.4.0 | replay for ML and analytics |
| Limits and short caches | Valkey, only data that may be lost. Web sessions move from Redis to PostgreSQL, sign-in state and lockouts to Keycloak | 9.2.2 | losing the cache must not sign out an exam |
| Analytics | ClickHouse | 26.8 LTS | see [analytics.md](../product/analytics.md) |
| Personal files | managed object storage in Kazakhstan | provider open | see [files.md](../architecture/files.md) |
| Scaling | KEDA from the exam calendar, HPA (scaling by load, built into Kubernetes) between exams | 2.21.2 | the HPA loop runs [every 15 seconds](https://kubernetes.io/docs/concepts/workloads/autoscaling/horizontal-pod-autoscale/), too slow for a start in one second |
| Student code | judge-node on separate hosts with KVM, outside the cluster | see [live-coding.md](../product/live-coding.md) | untrusted code has no network path to a store |

Check every version again on the day of installation. Move to the next Kubernetes line when Cilium and KEDA list it.

Cilium encrypts the traffic between nodes with WireGuard. The tool that issues the service certificates for mutual TLS is still open. The grade writer runs in its own pod and namespace, so a network rule can name it. The network is only a second wall: gradebook itself checks the human session and the passkey, so the rule also holds on Compose, see [grade-ledger.md](../security/grade-ledger.md).

A running exam may depend on three things: its own pods, its own database, and a local copy of the signing keys. The gateway gives it its own listener and connection pool. Automatic rejection at the gateway (Envoy AdmissionControl) covers analytics, export, MCP and bot only, because it cannot tell an answer from other traffic. A test stops core, identity, Valkey, OpenBao, Kafka and OpenFGA one by one during load.

## Recovery targets

RPO is how much recent data may be lost. RTO is how long the recovery may take.

| Loss | RPO target | RTO target |
|---|---|---|
| One node or zone, exam and gradebook | 0 | 60 s |
| Whole site | 5 min, ledger 1 min | 60 min |
| Approved requirement NFR-13, the condition for acceptance | 24 h | 4 h |

- Synchronous replication with `dataDurability: required` gives RPO 0 for a lost node and [may stop writes](https://cloudnative-pg.io/docs/1.31/replication/) when no standby is left.
- The archive of the write-ahead log (WAL), base backups and student files are copied by a backup host in Kazakhstan that pulls them. Production has no login there, and Garage has no object lock. A test tries to delete all backups with production credentials and must fail. Backups expire after 30 days.
- A restore into an empty namespace runs weekly and compares row counts and hashes. After every restore the deletions made since the backup are applied again.
- A second site in another Kazakh city comes with the first real course. A person decides about the switch.

## Release path (planned)

1. A pull request passes CI and gets a review.
2. CI builds each image once, adds a list of contents (SBOM), provenance and a keyless signature with cosign.
3. A change of the image digest in the environment folder is the release. Argo CD applies it. CI holds no cluster credentials.
4. Argo Rollouts starts the new version beside the old one, runs smoke tests and then switches. It goes back by itself when they fail. A gradual switch by SLO comes when there is enough traffic to judge it.
5. Database changes are made in two releases: add first, remove later. The old version keeps working in between.

Production deployment needs the owner's yes each time, as every deploy in this project.

### Exam freeze

- Argo CD gets a deny window from the exam calendar: 24 hours before an announced exam until 2 hours after it (proposal, tune after the first pilot).
- Edge rules, schemas, scaling limits and identity settings are frozen in the same window.
- Exam pods and nodes are ready 20 minutes before the start (target). An alert fires when they are not.
- An emergency fix in the window needs two team members and an entry in the history.

## Secrets

| Where | Today | Planned |
|---|---|---|
| Laptop, CI | `.env` generated by `make dev-env` (#31), ignored by git | same |
| Staging | none | own `.env`, later OpenBao |
| Production | none | OpenBao with short-lived PostgreSQL credentials, External Secrets, service identity instead of shared static tokens |

The repository is public. No secret enters git, not even in encrypted form. The few keys that open OpenBao are held by two people outside the platform. Database credentials of the exam service are issued before the exam window and outlive it.

## Supply chain

| Control | State |
|---|---|
| Exact versions of Go modules, npm and Python packages | on main and in the open pull requests, with some npm ranges in `web/` and `analytics/` |
| `govulncheck` and `pip-audit` in CI | in #31 |
| Actions pinned by commit | planned. In March 2026 an attacker [moved 76 of 77 tags](https://github.com/advisories/GHSA-69fq-xp46-6x23) of a popular action to malicious code |
| Images pinned by digest | Garage in #71, others planned |
| New versions wait 7 days, security fixes do not | planned, Renovate |
| The cluster accepts only signed images named by digest | planned, Kyverno |

## Open questions

- Which place in Kazakhstan gives three failure domains? None is confirmed, and three racks in one building do not count. Until a provider confirms it in writing, the honest claim is "survives the loss of one node". [Yandex Cloud](https://yandex.cloud/ru-kz/docs/overview/concepts/geo-scope) describes one data centre (ask the provider), VK Cloud opened a [second zone](https://vkcloud.kz/blog/vk-tech-zapustila-vtoruyu-zonu-dostupnosti-vk-cloud-v-respublike-kazakhstan/) in March 2026.
- Node and pod numbers come from the load test in [performance.md](../engineering/performance.md).
