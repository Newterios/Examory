# T-046 The same signed images run in Compose and in a local Kubernetes cluster

Owner: Aitbek. Phase: 1. Depends on: T-002, T-030. Size: L. YouTrack: LMS-95.

## Goal

CI builds each image once, adds a list of contents, proof of origin and a signature, starts the same images in a small Kubernetes cluster and runs the M4 scenario there. The laptop way with Compose stays as it is.

## Read

- `documentation/operations/platform.md` (target cluster, release path, supply chain)
- `documentation/architecture/decisions/ADR-017-kubernetes-gitops.md`
- `documentation/architecture/decisions/ADR-001-no-server-limit.md`
- `docker-compose.yml`
- `.github/workflows/ci.yml`
- `services/platform/httpx/server.go` (health and shutdown)

## Do

1. One library chart `deploy/helm/lib` and one small values file per service in `deploy/helm/services/<name>/`. Services are the ones of main on the day: Go services, both scorers, `web`, gateway. Versions of the research, check them again: Kubernetes 1.36.8, k3d 5.9.0, Helm 4.3.3.
2. The library gives every service: Deployment by image digest, Service, own ServiceAccount without a mounted token, start, readiness and liveness checks, CPU and memory requests and a memory limit from the values measured in T-026, non-root user, read-only root, no capabilities, a writable `/tmp`, spread over nodes, disruption budget, priority class, settings from ConfigMap and Secret.
3. Checks: liveness only says that the process runs. Readiness fails when the service cannot do its work. For the exam service it checks its own database only; Kafka or Valkey down must not take exam pods out.
4. Priority classes: `exam`, `core`, `web`, `batch`. Scorers and analytics are `batch` and give way first.
5. Shutdown: a pod gets out of the endpoint list, finishes open requests, then stops the relay. Set the grace time above the longest request; Compose uses 30 seconds today.
6. Migrations run as a Job with the migrator role of T-030 before the new version starts. The old version must keep working with the new schema.
7. Stores in k3d are simple single copies in `deploy/helm/dev-stores` with the same databases, roles, topics and rights as Compose. They come from the same scripts (`init-databases.sh`, `deploy/kafka/`). Operators and replicas are T-131.
8. Gateway: the image and settings of Compose. If T-045 is merged, add a second run with Envoy Gateway and the generated objects, and run the black-box suite of T-045 against both.
9. `make k3d-up`, `make k3d-e2e`, `make k3d-down`. The commands touch only the cluster `examory` and check the current Kubernetes context first, so nobody hits another cluster.
10. Build workflow `.github/workflows/images.yml`, reusable, with actions pinned by commit and minimal rights. For each image: one build, SBOM, provenance attestation, keyless signature with cosign on the digest. Pull requests build and test without publishing and without a signing right. Publishing happens only from `main` and tags.
11. Publishing to the GitHub registry makes the images public. Ask the owner before turning it on; until then the job runs as a dry run and the pull request says so.
12. A check command `scripts/verify-images.sh` confirms signature, workflow identity and digest for every image in the values. T-145 enforces the same rule in the cluster.
13. The same digest is used in Compose, k3d and the staging file of T-017. A test compares them.
14. Scan the built images for known holes and fail on a high finding with a fix available. Exceptions stand in one file with a reason and an end date.
15. Write commands and memory needs into `documentation/engineering/commands.md` and `documentation/operations/platform.md`.

## Done when

- `make k3d-up && make k3d-e2e` passes the M4 scenario on a clean machine and in CI: sign-in, quiz, signal, evidence, decision, unchanged grade. Today no manifest exists.
- During the scenario every Deployment is restarted one after another, and no saved answer fails or is lost.
- With Kafka scaled to zero the exam pods stay ready, answers are saved, and the events arrive after it is back.
- `helm lint`, a schema check of the rendered objects and a policy check (non-root, digest, limits, no mounted token) pass for all services. A test chart that breaks one rule is refused.
- `scripts/verify-images.sh` accepts an image built from `main` and refuses one that was built or signed elsewhere. If publishing is not allowed yet, this item is reported as not run.
- Compose and k3d use equal digests.
- `make m4 && make e2e` with Compose still passes.

## Do not

- No order of servers, no cloud account, no real cluster, no DNS.
- No Argo CD, Rollouts, KEDA, Cilium or Kyverno here (T-132, T-145).
- No setting or code path that exists only in Kubernetes.
- No secret in a values file, also not encrypted.
