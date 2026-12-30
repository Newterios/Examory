# ADR-016: Fair defence draw

Read this when you change who defends when, or the order inside a lesson.

Status: accepted on 28 December 2026. The owner proposed it and reported on the same day that the supervisor agrees, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. The team lead runs a separate queue product; its rules and pure Go packages are the source of the port. Before T-003 `project_management.md` (risk R10) named a defence queue as scope creep; it is now part of the agreed scope (ADR-001).

## Context

Places for a defence are scarce, and the first places are popular. With "first come, first served" a script wins. When a person hands out numbers, others suspect favour. A student with an accepted excuse needs a new chance without asking around.

## Decision

- Sign-up collects ranked days from publication until the draw. The time of signing up has no effect.
- The draw uses public randomness from the drand network that nobody can know in advance. Anybody can repeat the calculation.
- Nobody hands out a number: no teacher, no operator, no role.
- After the draw a freed place goes to the waiting list. When nobody waits, places are first come, first served.
- An accepted excuse, a moved lesson or a cancelled lesson gives a rebooking right.
- The code is module `defence` in `core`. It never reads risk signals and stores no points.

Not ported: Telegram identity, group set-up, advertising, votes, automatic penalties, student data and git history.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Keep the separate product and link to it | Two identities, and no knowledge of lessons or excuses |
| Separate service `defence` | It needs lessons, assignments and excuses in most operations; it has no other trust or runtime |
| First come, first served only | Rewards scripts |
| Random number from our own server | The operator could choose the result |
| One draw per lesson | Students must guess which day is popular |
| Fall back to the server seed when drand is down | Whoever blocks the network could pick between two results |
| Port the penalty rules | The long sign-up removes the value of speed, and a person decides about people |

## Consequences

- The proof has a limit. The list of entries must be published by hash before the random value appears, outside the module: as a receipt to each entrant and to the notary (ADR-022). Without that, the closing time is only the server's word.
- If drand cannot be reached, the draw waits. After a fixed time the round is marked "no draw", and the teacher calls students in person.
- First come, first served after the draw still rewards speed for the last free places. A limit per user reduces this.
- Demand can exceed time. The system compares places with the group list before the teacher publishes.
- The port keeps the tests of the old packages. The limits for a short collection window have to change, in code and in the database.
- A lawyer should look at the draw, because it is an automated decision about people.

## When to revisit

After the first semester of use, with numbers: students without a place, rebookings, and places taken within seconds after the draw.

Related: [defence-queue.md](../../product/defence-queue.md), [excused-absence.md](../../product/excused-absence.md).
