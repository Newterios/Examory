# ADR-004: Grade ledger

Read this when your change comes near a grade, a risk signal, or a client that could reach either.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. In open pull request #31 the service `grading` stores signals and reviews. Open pull request #56 adds grades to the same service and database, with a revision history.

## Context

FR-26 says that no signal changes a grade. The code of the open pull requests keeps this rule, and tests check it. The border still runs inside one program and one database account, so one fault reaches both sides. Attacks on grade systems are real: on 1 December 2026 students found unexpected grades of 100 points in their records, and the company behind the Platonus system [confirmed a security incident](https://www.kt.kz/rus/incidents/v_kazahstane_proizoshel_sboy_v_sisteme_platonus_1378005037.html) and limited outside access at eight universities.

## Decision

1. `gradebook` is the only writer of grades. Signals and reviews live in `integrity-review`. They share no database.
2. No network route, token scope or database role leads from integrity, ML, MCP, bot, CLI or defence to a grade write.
3. Grades are an append-only ledger with a SHA-256 chain per course run. A correction is a new entry.
4. The teacher saves drafts freely. Publishing needs a passkey touch, and the challenge is the hash of the exact command. One touch may cover a batch that is shown as a list.
5. A correction after publication needs a reason and a second person.
6. Points from quizzes and code tests arrive as proposals. They become grades when a teacher releases them.
7. `gradebook` checks audience, client, human session and signature itself. The rule also holds on a laptop without any network policy.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Keep grades and signals in `grading` | One account and one process for both |
| Session cookie with a confirm dialog, TOTP, or a code by Telegram | None of them is bound to the content of the command |
| National digital signature for each grade | Too heavy for daily grading; suitable for formal orders |
| immudb, or a blockchain | immudb is a second database under the Business Source License; a blockchain solves open consensus, which nobody needs here |
| Second person only for finals and unusual corrections | Less waiting for simple typing errors. The owner chose the stricter rule; see the last section |

## Consequences

- Teachers need devices for passkeys: two hardware keys each is the safe variant. Loss of a key needs a procedure with a second person.
- PostgreSQL cannot check a passkey signature. A separate verifier marks an entry as verified, and students and exports see only verified entries.
- A compromised web server could show one list and ask to sign another. `gradebook` therefore sends the teacher a summary through a second channel after publishing.
- The ledger must lose nothing after a crash, so a commit waits for a second node.
- Two people who agree on a false grade can still record it. The ledger shows who did it.
- Free text of a reason stays outside the chain, so that it can be deleted.

## When to revisit

After the first pilot course. If corrections wait for the second person for more than one working day, consider one signature plus notice to the student for small corrections before the course closes.

Related: [grade-ledger.md](../../security/grade-ledger.md), [invariants.md](../../security/invariants.md), ADR-022.
