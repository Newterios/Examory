# ADR-007: Authorization

Read this when you add a route, a role, a relation between people and courses, or a rule about who may do what.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. In open pull request #31 a user has one role and a student at most one group. Open pull requests #50 and #70 ask the service `courses` for course access.

## Context

The glossary allows several roles per person. A teacher may own a course, teach one group in another, and replace a colleague until March. A dean's officer sees excuses of one school. Role checks alone cannot express this. Some denials must hold for everybody, whatever a role says: no agent writes a grade.

## Decision

| Question | Where it is answered |
|---|---|
| Is this person related to this course, group or dean's office, also by delegation | OpenFGA, relations written from module `people` and `academics` |
| Is this kind of client or principal forbidden to do this command at all | Cedar policies inside `gradebook`, attendance and `absence` |
| Is this the owner of the attempt or file | a local check in the owning service |
| May this teacher grade in this course at this moment | a mandate stored in the ledger database (ADR-004) |

- Grade, evidence and role changes ask OpenFGA with the higher-consistency option.
- CI proves with the Cedar tools that no request with a bot, MCP, CLI, defence, service or admin principal may write a grade.
- Course owner and group teacher are different relations. A group teacher changes only the overlay of that group.
- One table lists every route, role and client. A test calls all of them.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Own permission table in Go inside `core` | Every relation is already there, and no copy can go stale. But `files`, `exam`, `gradebook` and `integrity-review` need the same answers, and each would copy the rules |
| Roles in the token only | Cannot express "instructor of one group until March" |
| OPA | A policy engine without a store of relations |
| SpiceDB | Equal in function; no decisive gain found |
| All denials in OpenFGA | A flaw of 2026 returned [wrong results after timeouts](https://osv.dev/vulnerability/GHSA-637h-v79h-mvqf) in some models. The last word on a grade must not depend on it |
| Denials as a small table in Go, tested over every combination | A good, simpler option; the set of clients and actions is finite. Kept as the fallback for Cedar |

## Consequences

- Rights live in several places. Each question above has exactly one owner, and the same fact is never decided twice.
- Relations are stored in `core` and copied to OpenFGA. A rebuild command and a comparison job are required.
- The formal check covers the policy text. The service runs the Go implementation, so the same generated requests must be run against both engines.
- If OpenFGA is down, writes stop. Exam answers continue, because they need only the attempt token (ADR-021).

## When to revisit

If the two Cedar engines give different answers, or if keeping relations in step causes a wrong access decision.

Related: [access.md](../../security/access.md), [invariants.md](../../security/invariants.md).
