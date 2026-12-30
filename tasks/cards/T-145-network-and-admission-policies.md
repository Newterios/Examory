# T-145 The cluster allows only listed calls and signed images

Owner: Aitbek. Phase: 6. Depends on: T-041, T-132. Size: L. YouTrack: LMS-190.

## Goal

A taken-over container reaches only the few peers it needs, no part outside the web path has a route to grade writes, and the cluster refuses images that our pipeline did not sign.

## Read

- `documentation/security/invariants.md` (INV-01, INV-02, INV-18, INV-19)
- `documentation/security/access.md`
- `documentation/architecture/decisions/ADR-004-grade-ledger.md`
- `documentation/architecture/decisions/ADR-017-kubernetes-gitops.md`
- `documentation/operations/platform.md` (network and supply chain)

## Do

1. Write one file of allowed pairs: caller, callee, port, reason. Start from the rights matrix of T-041 and the route file of T-045. A generator makes the Cilium policies from it. Nobody edits generated files by hand, and CI compares them.
2. Default deny for incoming and outgoing traffic in every namespace. Allow DNS, health probes and telemetry by name. Outgoing internet only for listed hosts: `telegram` to Telegram, `notary` to witnesses and time-stamp services, `core` to the drand relays, mail and push from the notification sender. Sandboxes and scorers have none.
3. Put the grade writer into its own pod and namespace with its own service account. Only `web` may connect to it. The read API of published grades runs apart, so the rule can name the writer.
4. Explicitly without a route to the grade writer: ML and scorers, integrity-review, `core` including defence, `telegram`, `mcp-student`, `mcp-teacher`, the console tool's entry, `files`, `coderun`, analytics. MCP and bot also have no route to integrity-review, exam and the documents of absence.
5. Turn on WireGuard between nodes in Cilium. Services that call each other also use the service identity of T-039, because a network rule does not know the person behind a call.
6. Kyverno rules (researched version 1.20.0): signature and provenance from our workflow, image by digest, normal user, read-only root file system, no added capabilities, no host paths, no mounted service account token unless listed, limits set. Start in report mode, fix all findings, then enforce.
7. Exceptions live in Git with owner, reason and end date. An expired exception fails CI.
8. If Kyverno is down, new pods in product namespaces are refused, and running exam pods continue. Test a node loss in this state, and give the exam namespace a rule that does not block its restart from a known digest.
9. Pair test: a test pod with the identity of each service tries all other services, stores and three outside addresses. The result is compared with the file of pairs.
10. Layer test. For a grade write with a wrong caller switch off one layer at a time: network policy, Cedar denial, token audience check, database role, broker right. The next layer must still refuse. Run the same without cluster rules on Compose, since staging may run that way.
11. Compromised `web`: with the identity of the web pod but without a teacher's passkey signature the write is refused by gradebook itself.
12. Add the policy view to the runbook: how to see a dropped connection and how to add a pair by pull request.

## Done when

- The pair test passes in CI on k3d, and a new unlisted call between two services makes it fail. This fails today: all containers of the Compose file share one network.
- An unsigned image, an image signed by another workflow and an image named by tag are each refused.
- For each layer switched off, the report shows which other layer refused the grade write.
- On Compose, without any network rule, the full refusal suite of T-041 and `make protected` of T-104 still pass.
- The web pod identity without a passkey signature cannot publish a grade.
- Loss of one node while Kyverno is stopped does not reduce the exam pods below their minimum.
- A connection from a scorer to an address outside Kazakhstan fails and is recorded.

## Do not

- Do not install Istio or another mesh. If one comes later, remember that it hides application ports from Cilium rules.
- Do not treat the network as the only protection of grades.
- Do not add a rule that allows a whole namespace because one call failed.
- Do not switch enforcement on during an exam freeze.
- Do not test the layers on a stand with real data.
