---
paths:
  - "docs/03_architecture/schemas/**"
  - "docs/03_architecture/events.md"
  - "services/platform/events/**"
  - "analytics/src/contracts/**"
---

# Contracts

Follow `.agents/skills/change-contract/SKILL.md`. In short: additions only, a new version for anything else, schema before code, consumers before producers, tests on both sides, review by all three.

An event carries ids and facts. No names, e-mail, answers in plain text, medical data or free text of students.
