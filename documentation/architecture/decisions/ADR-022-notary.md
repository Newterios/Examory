# ADR-022: Notary

Read this when you change the grade ledger, its checks, or what is published outside.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. No branch has a hash chain or a checkpoint.

## Context

The ledger in ADR-004 is a hash chain inside one database. An administrator with full rights can change an old grade and calculate the whole chain again. In a throwaway prototype such a rewrite passed the local check. Someone outside the database has to remember what the chain looked like.

## Decision

- `notary` is a separate process with its own account and key. It can read the ledger and cannot write to it.
- It checks every signature, every chain link and the right of the teacher at that time.
- It puts salted hashes of the entries into an append-only log (Tessera) that stays in Kazakhstan.
- It publishes signed checkpoints: name of the log, number of entries and one root hash. Checkpoints go to independent witnesses and to time-stamp services.
- A difference raises an alarm. It never changes a grade.
- The defence draw also sends its entry hash to the notary (ADR-016).

```mermaid
flowchart LR
  L[(Grade ledger)] -->|read only| N[notary]
  N --> T[(Log in Kazakhstan)]
  N -->|checkpoint| W[Independent witnesses]
  N -->|checkpoint| S[Time-stamp services]
```

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Hash chain in the database only | The person who can rewrite the data can rewrite the chain |
| A public blockchain | No need for open consensus; personal data questions |
| Publishing the salted hash of each grade | It can still count as personal data ([EDPB guidelines on blockchain](https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf)) |
| An audit table in the same service | Same account, same administrator |

## Consequences

- The notary detects a change. It does not prevent one, and it cannot know that a correctly signed grade is unfair.
- Independence is limited while one team runs the ledger, the notary and the identity provider. At least one witness must be run by the university or another party.
- If the ledger loses its last entries in a crash, the restored chain looks like tampering. The ledger therefore commits to a second node before the notary seals an entry, and a signed recovery procedure is rehearsed.
- If a witness is absent, the state is "not yet witnessed" and grading continues.
- Deleting a person's data after the retention period must keep the chain valid. Entries hold ids and codes; free text is stored apart.

## When to revisit

If no outside witness can be found before the pilot, start with time stamps only and say so in the thesis.

Related: [grade-ledger.md](../../security/grade-ledger.md), [threat-model.md](../../security/threat-model.md).
