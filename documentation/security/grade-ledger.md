# Grade ledger

Read this when you build or change anything that writes, corrects, shows, exports or verifies a grade, or that could change a result indirectly.

Decisions: [ADR-004](../architecture/decisions/ADR-004-grade-ledger.md) and [ADR-022](../architecture/decisions/ADR-022-notary.md). Rules INV-01 to INV-06 in [invariants.md](invariants.md).

## State on 28 December 2026

| Part | State |
|---|---|
| Teacher publishes or corrects a grade for a quiz attempt; each version is a new row in `grade_revisions`; a trigger blocks UPDATE and DELETE; the action is written to `audit_log` | in open pull request #56 |
| Signals and reviews in the same service `grading` and the same database | in open pull requests #31, #57 |
| Grades for assignments and defences, rubric, passkey, second person, hash chain, own service, notary | planned |

The trigger protects against a mistake in the code. The service account owns the tables today, so it does not protect against a taken-over service. Points are stored as `double precision` in #56 and become integers of a smaller unit in the ledger. The present service is described in [grading.md](../architecture/services/grading.md).

## Life of a grade

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> published: teacher's passkey
  published --> corrected: reason, two people
  corrected --> corrected: reason, two people
  published --> finalized: course closed
  corrected --> finalized
  finalized --> corrected: registrar and second person
```

| State | Who sees it | What can change |
|---|---|---|
| draft | assistant and teacher of the group | everything; no event, no notice to the student |
| published | also the student, with criteria, late rule and history | only through a correction |
| corrected | the same; old and new value stay visible with a reason code | the same |
| finalized | the same, and the official results | only a command of the registrar with a second person |

Points from a quiz, a code test, a text model or an import are proposals. The teacher sees the list with exceptions and releases them for the group with one passkey touch. The ledger then holds one entry per student and one batch id. A proposal never contains a risk signal.

## How a grade is published

```mermaid
sequenceDiagram
  Teacher->>web: publish these 25 drafts
  web->>gradebook: prepare
  gradebook-->>web: exact command, list of changes, nonce, expiry
  web-->>Teacher: list, passkey request
  Teacher->>gradebook: signature, through web
  gradebook->>Ledger: append
  Notary->>Ledger: read, check signature and chain
  Notary-->>gradebook: verified
  gradebook-->>Teacher: summary by a second channel
```

1. The command is written in one fixed form (JSON by [RFC 8785](https://www.rfc-editor.org/rfc/rfc8785)). Its SHA-256, with a nonce (a random value used once) and an expiry of 5 minutes (design value), is the challenge of the passkey. If one point changes, the signature does not fit.
2. `gradebook` checks that the token is a web session of a person, that the sign-in is fresh, and that the version of every item is still the one that was shown. A stale version gives 409.
3. The database function `append()` is the only way to write. It checks that the teacher has a mandate (a stored right to grade) for this course and group today, that points are between 0 and the maximum, that the sequence has no gap, and for a correction that actor and approver differ.
4. The summary tells the teacher the number of grades, the lowest and highest value and the number of changes between pass and fail. It uses another channel, because a taken-over web server could show one list and ask to sign another. The message itself contains no grade; it links to the summary.
5. The student gets the neutral notice "You have an update in Examory".

## What an entry contains

| Field | Meaning |
|---|---|
| course run, sequence number | order in the chain of this course run |
| command id, actor, approver | who signed; the signatures are stored with the command |
| student reference | a random id; the link to the person is in module `people` |
| item, rubric version, scheme version, due date, late rule | the inputs this grade used |
| points, maximum | integers of the smallest unit |
| replaces, reason code | the earlier entry and why it is corrected |
| recorded at, salt, previous hash, hash | SHA-256 over the entry and the hash before it |

A free-text reason is a separate record that can be deleted. The entry holds only its keyed hash, because a teacher may write something personal there. The code `risk_signal` does not exist as a reason. This stops nobody from choosing another word, so the real protection is that signals have no path here and that the grading form hides them until the points are saved.

## Indirect changes

A result also depends on weights, maximum points, rubric, deadline, late rule, attempts, defence rules, answer key and excuses.

- A published grade keeps the inputs it was published with. Nothing recalculates it.
- When a later change would give another result, the teacher gets a proposal with old and new value. Accepting it is a normal correction.
- Before publication such a change is a [change set](../architecture/decisions/ADR-011-change-sets.md) with a preview of every affected student. Agents and the CLI can only draft it.
- An accepted excuse moves dates and opens a new defence choice. It writes no points, see [excused-absence.md](../product/excused-absence.md).

## Who checks the ledger

PostgreSQL cannot check a passkey signature, and a person with full rights in the database can rewrite a row and recalculate all hashes after it. So a second process, `notary`, with its own account and only a read right on the ledger:

1. checks every signature, mandate and link of the chain, and keeps the result, verified or rejected, in its own store. `gradebook` reads it: the student's view, totals and exports use verified entries only;
2. puts salted hashes of the entries into a log and builds a checkpoint: number of entries, root hash, signature;
3. sends only the checkpoint to witnesses outside the control of the team and to two time-stamp services. One of them is the [national certification centre](https://pki.gov.kz/en/to-developers/), whose service answered a test request on 28 December 2026. The entries and the log stay in Kazakhstan;
4. raises an alarm for a rejected entry, a changed old entry, or no new checkpoint for 5 minutes (target).

A rejected entry stays visible for the investigation. If witnesses are missing, the entry is shown as "not yet witnessed", and results continue. No witness has agreed yet. The first candidate should be a unit of the university.

## What this does not stop

- Two people who agree on a false grade. The ledger shows both names; sampling of corrections and the visible history for the student are the answer.
- A teacher's computer that is controlled by somebody at the moment of the touch. The summary makes it visible afterwards.
- A false grade written with honest intent. The student has the appeal, and the first grader cannot decide it alone.

A ledger can only prove that history was not changed. It cannot prove that a grade is fair.

## Operation

| Topic | Target |
|---|---|
| Append and publishing time | see [performance.md](../engineering/performance.md) |
| Entry verified and in a checkpoint | p95 up to 60 s |
| Loss after a crash | none: a commit waits for a second database node, and only entries on both nodes get a checkpoint |
| Restore | monthly, must match the last outside checkpoint |

If the ledger stops, drafts and reading continue and publishing waits. If the notary stops, new entries wait as "being verified". A lost passkey is replaced in person; until then the registrar records urgent results with two signatures.

## Tests before release

- Replay a copied session cookie: publishing fails, an alert appears.
- Change one value after "prepare", use an expired signature or one of another person, approve one's own correction, publish without a mandate: all refused.
- Call the grade route with every other token and from every other container: refused and recorded.
- Change one old row and recalculate the chain in a copy, then restore an old backup: the outside comparison finds both.
- Write an entry with a false signature through the service account: it never becomes verified.
- Confirm a signal, finish a defence, apply an excuse order: the list of grades is unchanged.

## Open questions

- Who is the second person: course lead, head of department or registrar? The university decides. Two eligible people per course and a deputy are needed, or corrections will wait.
- Is a synced passkey enough, or do teachers get two hardware keys each? This has to be tried on real classroom computers.
- Which system is the official record during a pilot, and how long are grades and signatures kept?
