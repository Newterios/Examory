# T-132 Git describes the cluster, and exams get capacity early and no changes

Owner: Aitbek. Phase: 6. Depends on: T-045, T-049, T-131. Size: L. YouTrack: LMS-180.

## Goal

Argo CD builds the whole cluster from the repository, a bad release goes back without a person, and the exam calendar blocks releases and adds pods before the start.

## Read

- `documentation/operations/platform.md` (release path, exam freeze, secrets)
- `documentation/architecture/decisions/ADR-017-kubernetes-gitops.md`
- `documentation/product/exams.md` (preparation, states of an exam)
- `documentation/operations/observability.md` (names of metrics, alert for missing pods)
- `documentation/operations/runbooks.md` (section Exam day)

## Do

1. Add Argo CD applications in layers with sync waves: operators, stores, secrets, platform services, product services, channels, ML and analytics. One folder per environment holds only differences and image digests. Researched versions: Argo CD 3.6.7, Argo Rollouts 1.11.0, KEDA 2.21.2. Check them on the day.
2. A release is a pull request that changes a digest in the environment folder. CI writes this pull request and holds no cluster credentials.
3. Secrets: install OpenBao and External Secrets. Git holds references only. Write the start procedure of an empty cluster, including who holds the unseal shares (two people, outside the platform). Database credentials of `exam` are issued before an exam window and live longer than it.
4. Rollouts: start the new version beside the old one, run smoke tests, then switch. After the switch watch error rate and p95 of the service for a set time and return to the old version when a goal is broken. Use a gradual switch by percent only when there is enough traffic to judge it. Write this trigger down.
5. Database changes go in two releases: add first, remove later. Add a CI check that a release does not both add and drop in one migration set, so the way back always works.
6. Exam calendar: `exam` offers an internal read-only list of time slots with start, end and expected participants. No course names and no people in it.
7. KEDA reads this list through its metrics scaler and brings exam pods to the needed number 20 minutes before the start (target). HPA works between exams. Exam pods never scale to zero.
8. Priorities: exam and its database highest, then sign-in and gradebook, then core and web, then channels, then ML, analytics and batch work. When nodes are full, the lowest go first.
9. Freeze: a job turns the slots into Argo CD deny windows, from 24 hours before an announced exam until 2 hours after it (proposal). The window covers applications, schemas, scaling limits, identity settings and the edge plan of T-134. Two overlapping exams give one joined window.
10. Emergency change in a window: two team members approve, the reason is stored, and the window stays for everything else. Test both the allowed and the refused way.
11. Alerts: exam pods or replicas missing 20 minutes before a start, a deny window that was not created for a planned exam, a calendar that cannot be read. If the calendar is unreadable, keep the last known windows and do not open them.
12. Update the runbook section Exam day with real commands and mark which steps are automatic.

## Done when

- One documented command brings an empty k3d cluster to a healthy state from Git, and the M4 scenario passes there. This fails today: no branch has a cluster description.
- A test release with a broken smoke test never receives traffic. A test release that breaks the error goal after the switch is rolled back without a person. Both runs are recorded.
- A digest change inside a test exam window is refused and applied after the window ends.
- For a test exam with a known number of participants the ready pods reach the number 20 minutes before the start, and a full node evicts ML before exam.
- A manual change in the cluster is shown as drift and reverted.
- A secret scan of the repository and of rendered manifests finds nothing.
- An emergency change with one approval is refused.

## Do not

- Do not deploy to a paid cluster or to staging without the owner's yes.
- Do not give CI a cluster key.
- Do not let the calendar decide who may take an exam. It controls capacity and releases only.
- Do not add Kargo, a second GitOps tool or a service mesh.
- Do not use Envoy AdmissionControl on the exam route.
