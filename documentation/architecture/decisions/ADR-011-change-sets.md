# ADR-011: Change sets

Read this when you add a way to edit course configuration, or a field that somebody can edit.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. The open pull requests change a course or assignment directly through their API.

## Context

A teacher often needs one small difference for one group. The same edit can come from the web, the command line, an AI agent or a file import. A wrong date reaches a whole group at once. An agent can also be misled by a text it reads, so its word is no proof that a person agreed.

## Decision

Every configuration edit is a change set with these steps:

```mermaid
flowchart LR
  A[Draft] --> B[Validation]
  B --> C[Diff]
  C --> D[Approval on the web]
  D --> E[Apply]
  E --> F[Revert = new change set]
```

- The server computes the diff: affected groups and students, old and new dates, warnings.
- Approval is bound to the hash of the diff. An edit after approval cancels it.
- The server sets the risk class by the effect of a field. Unknown fields count as high risk.

There are three classes: one click, a fresh passkey check, and a passkey with a second authorised person. The table is in [agents-and-bots.md](../../product/agents-and-bots.md#approval).

- Grades, attendance marks and excuses never travel in a change set.
- Published grades keep the scheme they were given with. A later difference becomes a proposal for the teacher.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Direct edits with a "dry run" flag | The caller, possibly an agent, chooses the flag |
| A confirmation token returned to the caller | The agent can use it itself |
| Approval for a time period after login | One touch would cover changes that nobody saw |
| A separate service `changes` with steps in several services | Needs a distributed transaction. All course configuration is in `core`, so one transaction is enough |

## Consequences

- One diff, one audit trail and one undo for all channels.
- The form in the web client also creates a change set, so a simple edit must stay one action for the person.
- A teacher can click through a long list. The page puts unusual items first and limits the number of items.
- Two teachers can edit one course at once. A conflict is reported only when the same places changed.
- `gradebook` must answer how many published grades a change concerns. If it does not answer, the change is not applied.

## When to revisit

If teachers approve without reading (visible as many reverts after approval), or if a second service gets configuration of its own.

Related: [agents-and-bots.md](../../product/agents-and-bots.md), [academic-model.md](../../product/academic-model.md).
