# ADR-017: Kubernetes and GitOps

Read this when you change the production platform, a release step or a cluster component.

Status: accepted on 28 December 2026. The owner proposed it and reported on the same day that the supervisor agrees, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. The proposal and the architecture excluded Kubernetes until T-003 (ADR-001). Open pull request #31 has a Compose file with one broker and one PostgreSQL server.

## Context

An exam start brings many students in one second. The planning case is 3,000 students, about 300 requests per second at the start and 450 answer writes per second at the peak (estimates, no measurement). A single server cannot be updated or fail during an exam. Untrusted code and grades need separate machines and network rules.

## Decision

| Need | Choice |
|---|---|
| Cluster | Kubernetes with three failure domains and separate node pools for exam, general, stateful and sandbox work |
| Entry | Envoy Gateway with Gateway API; nginx on a laptop |
| Network rules | Cilium, everything denied by default |
| PostgreSQL | CloudNativePG, three instances per cluster, synchronous copy |
| Kafka | Strimzi, three brokers, replication factor 3 |
| Cache | Valkey, only for data that may be lost |
| Delivery | Argo CD and Argo Rollouts from Git |
| Scaling | KEDA, prepared from the exam calendar before the start |

During an exam freeze no release reaches the cluster. The laptop uses the same images with Compose.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Compose on one or two servers | No scheduled scaling, no operators, one failure domain. Remains the setup for a laptop and for M4 |
| Nomad | No comparable operators for PostgreSQL and Kafka were evaluated |
| ingress-nginx | [Retired](https://kubernetes.io/blog/2025/11/11/ingress-nginx-retirement/) |
| Flux in place of Argo CD | Equal in function; Argo CD has a user interface for the defence and works with Rollouts |
| Deploy from CI with cluster credentials | CI would hold the keys of production |
| Scaling by load only | Reacts after the peak of an exam start |

## Consequences

- This is the largest operating cost of the design. Each product needs an owner, an upgrade date and a rehearsed failure.
- Versions depend on each other. On 28 December 2026 Kubernetes 1.36 was the newest version inside the tested ranges of the chosen products; its support ends on 28 June 2027.
- Three nodes in one building are one failure domain. No place in Kazakhstan with three domains is confirmed. Until then the honest name of the target is "survives the loss of one node".
- The gate against writes to grades must hold in the application too, because Compose has no such network rules.
- Backups need a store that production credentials cannot delete, and a restore rehearsed regularly.
- Canary releases need traffic. Until there is enough, a release is checked with smoke tests and a quick way back.

## When to revisit

If no hosting with at least three nodes is found, or if a load test shows that a smaller setup carries the exam with a tested failover.

Related: [platform.md](../../operations/platform.md), [runbooks.md](../../operations/runbooks.md), [performance.md](../../engineering/performance.md).
