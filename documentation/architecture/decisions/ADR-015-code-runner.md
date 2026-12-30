# ADR-015: Code runner

Read this when you work on coding tasks, hidden tests or anything that executes code written by a student.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. No branch runs student code.

## Context

A student program is hostile input by definition. It may try to read the hidden tests, print "PASS", use the network, or leave the sandbox. A container shares the kernel of the host, and 2026 brought a published gVisor escape and a kernel flaw that works across containers.

## Decision

- Own service `coderun` for tasks, drafts, queue and results, and own agent `judge-node` on separate Linux hosts with KVM.
- One Firecracker microVM per job, without a network card. The VM is destroyed after the job and never serves a second student.
- Inside the VM the open-source sandbox go-judge limits processor time, memory and processes for each test.
- The VM gets the source and one input and returns output. Expected outputs, checkers and points stay outside.
- Comparing and signing run on a host that never executes student code. The signature covers source hash, task version, limits and verdicts.
- The receipt is given when the code is stored. A full queue never costs a student the deadline.
- The score is a proposal. A teacher releases it in `gradebook` (ADR-004).

```mermaid
flowchart LR
  S[Student code] --> C[coderun]
  C -->|source and one input| N[judge-node<br/>microVM]
  N -->|output only| J[coderun, judge host<br/>compare and sign]
  J -->|signed proposal| G[gradebook]
  T[Teacher] -->|releases| G
```

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Judge0 | Last release in April 2024, needs an old kernel interface and [privileged containers](https://raw.githubusercontent.com/judge0/judge0/v1.13.1/docker-compose.yml) |
| Piston | Privileged container on the host kernel, no model for hidden tests |
| gVisor or Docker alone | See context |
| Kata Containers | A larger surface and a container stack we do not need |
| Hosted sandboxes (Modal, E2B) | Student code would leave Kazakhstan. Modal may serve demo data and load tests |
| Running code only in the browser | Good for practice; the result can be changed by the student |

## Consequences

- Needs hardware with KVM in Kazakhstan, best as at least two equal hosts. No available offer has been confirmed.
- Firecracker also had flaws. Host patching is part of operation, and the network card and memory balloon stay off.
- Snapshots start a VM faster and break after a host update. A cold start must work as the fallback.
- SQL tasks need a prepared PostgreSQL inside the VM and an account without superuser rights.
- A Mac has no KVM. Developers use a local mode that production refuses to start with.

## When to revisit

If two suitable hosts cannot be found, or if a maintained execution server appears that keeps expected outputs outside the sandbox and signs results.

Related: [live-coding.md](../../product/live-coding.md), [threat-model.md](../../security/threat-model.md).
