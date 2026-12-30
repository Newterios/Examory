# ADR-010: Academic core

Read this when you work on courses, groups, the calendar, deadlines, attendance or excuses, and need to know which part owns a fact.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Open pull request #43 has the service `courses`; #59 has `assignments` with one group and one deadline per row.

## Context

A lesson must stand on a teaching day. A deadline belongs to a student of the same course run. A moved holiday moves lessons and deadlines. The database can guard such rules only when the data is in one place. A medical certificate is the opposite case: almost nobody may come near it.

## Decision

Modules of `core`:

| Module | Owns |
|---|---|
| `people` | persons, roles, groups, membership with dates |
| `academics` | calendar, catalogue, course versions and runs, timetable, assignments, rubrics, grading scheme, policy resolver |
| `attendance` | append-only marks and corrections |
| `defence` | defence days, draw, queue, outcome (ADR-016) |
| `notifications` | inbox, preferences, delivery plan |
| `changes` | change sets (ADR-011) |

- `absence` is a separate service with its own database, key and storage. It holds excuse requests, certificates and orders.
- A deadline is stored as a rule, for example "practice of week 3". The resolver turns it into a time for each student, stores the result and can explain it.
- Attendance changes only by the teacher's mark or by a recorded decision of the dean's office with an order number. The original mark stays visible. The teacher sees "excused by order" and the history, never the medical reason.
- A personal extension only moves a date later. Revoking it restores the old date.
- A passed deadline is frozen. A later transfer or moved lesson does not make old work late.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| A service each for calendar, timetable and attendance | The strongest rules would become eventual |
| One separate service `academics` beside `core` | The same content with one more network border |
| Certificates as a table in `core` | Teacher queries would run next to medical data |
| Each service computes deadlines itself | Views drift apart |

## Consequences

- `core` becomes the largest program. Module borders need checks in CI.
- Many layers of inheritance are hard to explain. Start with university defaults, course version and course run, then groups and students. Add a layer only for a real rule.
- A calendar change can touch thousands of rows. It runs as resumable jobs per course run and shows "recalculating".
- Attendance decides about admission to the final exam. The system shows the numbers; a named person confirms a refusal.
- The university's own rules for attendance and admission are known only from an unofficial guide. They must be confirmed before they become defaults.

## When to revisit

When the university offers an official source for groups or the timetable, or when one module needs its own load or trust level.

Related: [academic-model.md](../../product/academic-model.md), [excused-absence.md](../../product/excused-absence.md), [planned-services.md](../services/planned-services.md#core).
