# Testing

Read this when you add behaviour or plan how to prove it.

This is the target. On `main`, CI checks `sim/`, `ml/` via `scripts/ci/ml_tests.py` (which fails if a `test_*.py` file is outside its explicit package table), `web/` and `analytics/` as soon as their lockfiles exist, and supply-chain checks (OSV-Scanner, `govulncheck`, `pip-audit`, `actionlint`, `zizmor`, `gitleaks` and Squawk for SQL migrations). Pull request #31 adds unit, integration and scenario tests of the Go core. The access matrix, axe on whole pages, load and failure tests are planned.

| Level | Proves | Where | When it runs |
|---|---|---|---|
| Domain | rules and calculations, without I/O | next to the code | every commit |
| Use case | order of steps, permissions, errors, with fakes | `internal/app`, Vitest | every commit |
| Contract | producer output fits the JSON Schema; consumers accept old and new forms, duplicates and unknown fields | producer and consumer | every commit |
| Integration | SQL, locks, outbox, consumer, Redis scripts on real servers | `//go:build integration` | every pull request |
| Scenario | one user story through the gateway | `make m4 && make e2e`, later Playwright | every pull request that touches it |
| Access | every role against every endpoint, including ids of other people's objects | table test per service | every pull request |
| Load | latency and loss at an exam start | k6 scripts in `tests/load` (planned) | before a release |
| Failure | broker, database or service gone for a while | integration tests, later chaos runs | before a release |
| Accessibility | WCAG 2.2 AA | axe in component and page tests, keyboard by hand | every web pull request |

## Rules

- First the failing test, then the code. A test that passes without the change is deleted or repaired.
- Property tests for calculations with many inputs: grades, schedules, deadlines, late penalties.
- Time comes from a fake clock. No sleeping.
- Test data is invented. Real names, e-mails and student work never appear in fixtures.
- Statistics and ML follow the verification plan: thresholds frozen on validation, cohort-level intervals, synthetic data named as synthetic.
- A flaky test is a bug with an owner. It is not retried until green and not silently skipped.
