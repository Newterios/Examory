# T-092 Each program runs in its own microVM without a network card

Owner: Aitbek. Phase: 3. Depends on: T-091. Size: L. YouTrack: LMS-142.

## Goal

A `judge-node` takes one job from `coderun`, runs it in a Firecracker microVM that has no network card, returns output and usage, and destroys the machine. An escape would find source code and one input on the host, and no expected output, key or credential of another system. Requirements: FR-214, FR-218.

## Read

- `documentation/architecture/decisions/ADR-015-code-runner.md`
- `documentation/product/live-coding.md` (sections "From code to grade", "Where it runs")
- `documentation/security/threat-model.md`
- `documentation/operations/platform.md`
- `documentation/operations/runbooks.md`

## Do

1. Create `services/judge-node` (Go): `cmd/judge-node` for the host and `cmd/judge-agent` for the guest. It implements the executor interface of T-068 (`Compile`, `RunCase`, `Interact`, `Close`) and the lease client of T-091. The host only dials out, with mutual TLS.
2. Firecracker with its jailer: own user id per job, cgroup v2, seccomp. Devices: read-only root disk, throwaway overlay, vsock. No network device, no balloon, no virtio-mem, serial console off. Version 1.19.0 was current on 28 December 2026; check the newest release and its advisories. `firecracker-go-sdk` is unmaintained since 10 November 2026, so write a small client for the few calls we need from the official OpenAPI file.
3. Inside the guest `go-judge` (1.14.2 on that date) with `-no-fallback`, its default seccomp profile and without `-net-share`. A fresh container for each test. Compilation finishes first; then the guest gets one input at a time.
4. Host to guest protocol: length-prefixed frames with size and time limits. Answers carry exit status, output bytes and usage. There is no field for a verdict or points. The host treats every byte from the guest as hostile.
5. Snapshots: build them on each host at start, per language, before any student data, and test them before use. Restore into a pool. If a restore fails, use a cold start; this path is tested in CI, not only written. A snapshot holds no token or key. Guest kernel 5.18 or newer, so the random generator gets a new seed after a restore.
6. A machine serves one job and is destroyed. A checker or an interactive partner written by a teacher runs in a second machine; the host relays the two byte streams with limits. Do not use the pipe feature of `go-judge` for this.
7. Images, one read-only root per language, pinned by digest for a semester: Python 3.14, Java 25, Go 1.27, C++ with GCC 16, Node 26, PostgreSQL 19 (proposed versions; ask the teachers). Publish the list of libraries. Security updates make a new digest and run all sample packages again.
8. SQL: data directory prepared before the snapshot, a new database from a template for each test, a role without superuser rights, statement timeout, several hidden data sets. Rows go back as typed values, and the judge compares them outside.
9. Usage: the host reads CPU time and wall time of the machine and compares them with the guest's report. A clear difference makes the job a platform error for review.
10. Host as code in `deploy/judge-host` (Ansible): kernel 6.18.64 or a newer fixed one, nested KVM, SMT, KSM and swap off, fixed CPU frequency, outbound only to `coderun`, nothing else installed. A start-up gate runs these checks and refuses leases when one fails.
11. Two equal hosts at least, with a CPU that the Firecracker documentation lists as tested. One slot is one physical core. Drain: finish running jobs, take no new ones, patch, run the sample packages, return.
12. Validation of packages (time limits, reference solutions) runs on this class of host. A limit measured on a laptop is only a hint.
13. Record in `documentation/operations/platform.md` who provides the KVM machines, the CPU type, price source and date, and what is still open. No address and no host name. If no host is available, say so, run on a Linux runner with KVM in CI, and leave production hosting open.

## Done when

- The same sample packages give the same verdicts on `judge-node` and on the local executor, for five languages and SQL, 100 times in a row. It fails today, because there is no node.
- A required CI job on a runner with KVM runs the hostile set: too many processes, too much memory, output without end, file and device access, network attempts, writing a fake result, ending early, a process left behind. Marker files on the host stay unchanged, and forged results score 0.
- The same job turns red when one protection is switched off on purpose in a test configuration.
- In 10,000 jobs no machine id serves two jobs. 1,000 restored machines give different random bytes.
- Test 2 sees no file and no process of test 1.
- Killing a node returns its jobs to the queue, and each gets one judgement.
- With snapshots disabled all jobs finish through the cold start; both start times are measured and written down.
- A search of memory snapshot, disk image and host finds no expected output, signing key or database password.
- Production refuses to start with the local executor, and a host with SMT on refuses leases.

## Do not

- No signing, comparing or scoring on this host. That is the judge program of T-091.
- No student code on Modal or another service abroad.
- No package installation while a job runs, and no network for "just one library".
- Do not publish details of an isolation gap in this public repository. Report it to the owner and fix it first.
