# 2026-12-31 T-002 Main protection and CI for web, analytics and supply chain

Branch: `T-002-ci-and-protection`. The owner approved the pull request and its merge on 31 December 2026. Author: Aitbek.

## Result

CI now has dedicated workflows for `web/`, `analytics/` and supply chain checks without `paths` filters, so every required check passes on `main` while those folders are absent and enforces lint, typecheck, tests, build and dependency audits as soon as they appear. All `ml/` unit tests are discovered through an explicit package table in `scripts/ci/ml_tests.py` that fails if any `test_*.py` is unregistered. Every GitHub Action in `.github/workflows/` is pinned by full commit SHA with minimal job-level permissions and `persist-credentials: false`. The `main` branch ruleset payload is prepared in `.github/rulesets/main.json` and ready to apply once the owner confirms.

## Changes

- `scripts/ci/ml_tests.py`, `scripts/ci/test_ml_tests.py`: discover every `test_*.py` under `ml/`, map each folder to its pinned requirements file in `PACKAGE_GROUPS` (including open PR packages `ml/service/tests`, `ml/replay`, `ml/moodle`, `ml/experiments/behavior`, `ml/experiments/calibration_poc/tests`, `ml/integrity_service`, `ml/proctoring`), isolate virtual environments when multiple requirements files are active, and fail on any unmapped test file.
- `.github/workflows/web.yml`: checks `web/package-lock.json`, uses Node `24.24.0`, runs `npm ci --ignore-scripts`, `npm run lint`, `npx next typegen`, `npx tsc --noEmit`, `npm test`, `npm run build`, and `npm audit --omit=dev --audit-level=high`.
- `.github/workflows/analytics.yml`: checks `analytics/package-lock.json`, uses Node `24.24.0`, runs `npm ci --ignore-scripts`, `npm run typecheck`, `npm run lint`, `npm test`, `npm run build`, and `npm audit --omit=dev --audit-level=high`.
- `.github/workflows/supply-chain.yml`: runs `actionlint` `v1.7.12` and `zizmor` `v1.34.0` (`pedantic`), SHA-256 verified `osv-scanner` `v2.8.1`, pinned `govulncheck@v1.11.0` and `pip-audit==2.10.1`, SHA-256 verified `gitleaks` `v8.30.1` across the pull request commit range (`--redact`), and SHA-256 verified `squawk` `v2.77.0` on `services/**/migrations/*.sql` when present.
- `osv-scanner.toml`: records one temporary acceptance (`effectiveUntil = 2027-02-15`) for `GHSA-rr9w-vmjp-9cg9` (`CVE-2026-137940`) in transitive `pillow==13.0.0` via `matplotlib==3.11.2`, which has no upstream fix yet and is unreachable because Examory does not call `PIL.ImageMath`.
- `.github/workflows/ci.yml`, `.github/workflows/agent-workspace.yml`: pin every action by full commit SHA with version comments, set workflow `permissions: {}` and job-level `contents: read`, add `persist-credentials: false`, disable implicit `setup-go` cache on tag-triggered `ci.yml`, pin `ruff==0.17.8`, and run `scripts/ci/ml_tests.py --install`.
- `.github/rulesets/main.json`: GitHub ruleset payload requiring pull requests, one approving review from another member, stale review dismissal on push, last-push approval from another person, resolved threads, all 13 required GitHub Actions checks, no force push, no deletion, and no bypass.
- `documentation/engineering/git.md`, `documentation/engineering/testing.md`, `README.md`, `documentation/state/NOW.md`, `tasks/BOARD.md`: updated to reflect the new CI workflows, three-member contract review rule, and pending ruleset activation.

## Decisions

- Used newer checked tool versions than the 28 December notes: OSV-Scanner `v2.8.1` (was `2.7.1`), zizmor `v1.34.0` (was `1.33.1`), Squawk `v2.77.0` (was `2.75.0`), gitleaks `v8.30.1`, actionlint `v1.7.12`, Node `24.24.0`, ruff `0.17.8`, pip-audit `2.10.1`, govulncheck `v1.11.0`.
- Used `--data-source native` with OSV-Scanner because its default `deps.dev` resolver mapped unpinned transitive `pillow` in `ml/requirements.txt` to `9.5.0` (88 stale alerts), whereas native PyPI resolution matches actual `pip` installation (`pillow 13.0.0`, 1 unfixed medium advisory).
- Created isolated per-requirements virtual environments in `scripts/ci/ml_tests.py` when more than one requirements file is active because `ml/proctoring/requirements.txt` pins `numpy==2.2.6` while `ml/requirements.txt` pins `numpy==2.3.5`.
- Kept `Build and test Go services` as the job name in `ci.yml` and `.github/rulesets/main.json` so `main` stays unchanged; note that PR #31 renames that job to `Build, vet, race-test and vulncheck Go services` and will need to keep the name or update the ruleset in T-006/T-008.

## Checks

| Command | Result |
|---|---|
| `python3 -m unittest discover -s scripts/ci -v` | passed (5 tests; all 5 failed before implementing `scripts/ci/ml_tests.py`) |
| `uv run --python 3.12 --with-requirements ml/requirements.txt python scripts/ci/ml_tests.py` | passed (44 tests in `ml/tests`) |
| `uvx ruff==0.17.8 check ml analytics scripts/ci` | passed |
| `GITHUB_TOKEN=$(gh auth token) uvx zizmor==1.34.0 --persona=pedantic .` | passed (0 findings) |
| `actionlint` (v1.7.12) | passed (0 findings) |
| `grep -rnE 'uses: .*@v[0-9]' .github` | passed (0 matches) |
| `osv-scanner` v2.8.1 (`--data-source native --allow-no-lockfiles --config osv-scanner.toml`) | passed (1 accepted transitive advisory filtered) |
| `uvx pip-audit==2.10.1 -r ml/requirements.txt --ignore-vuln CVE-2026-137940` | passed (1 ignored) |
| `go run golang.org/x/vuln/cmd/govulncheck@v1.11.0 ./...` in `sim/` | passed (0 vulnerabilities) |
| `gitleaks` v8.30.1 on runtime-generated synthetic token in `/tmp` git repo (never pushed) | passed (caught leak with non-zero exit, redacted; 0 leaks in repo dir) |
| GitHub Actions baseline on throwaway branch `T-002-verify-tmp` (`f255ca2`, no `web/`/`analytics/`) | passed (12/12 jobs green) |
| GitHub Actions red-gate proof 1 (`e33761e`: PR #66 `web/` with failing test, PR #68 `analytics/`, unmapped `ml/unmapped_probe/test_probe.py`, unpinned `actions/checkout@v4`) | `Analytics` passed; `Web` failed at `Unit tests` (131 passed, 1 failed); `Unit tests of ml/` failed on unmapped file; `Audit GitHub Actions workflows` failed in `zizmor`; `OSV-Scanner` reported 1 fixable dev finding in PR #66 (`minimatch` 11.0.22, `GHSA-p9q2-3w37-w9wr`, CVSS 5.9, fixed in 11.0.25) |
| GitHub Actions red-gate proof 2 (`9605aec`: TypeScript error in `web/`) | `Web` failed at `tsc --noEmit` (`error TS2322`) |
| `node scripts/ai/check.mjs` | passed |

Throwaway branch `T-002-verify-tmp` was deleted both locally and on `origin`.

## Correction after the merge

The first version of the secret scan (#76) did not see text that was added only in a merge commit, because `git log` hides these changes. The scan now uses `--diff-merges=first-parent`. gitleaks 8.30.1 was tested on a throwaway local repository with an invented value: the old options missed it, the new ones found it. A scan of all branches on GitHub gave two findings, both false: the words about MinHash in `docs/06_reports/prob-period-1.md`.

## Left open

- After T-157: owner confirmation to apply `.github/rulesets/main.json`, which would refuse the force-push of T-157, via `gh api --method POST repos/Newterios/Examory/rulesets --input .github/rulesets/main.json`.
- After the ruleset is active: verify direct push refusal to `main` (empty commit with local hooks off) and verify a PR with a broken web test cannot be merged.
- Open PR finding to fix in T-009/T-011 (not touched here): PR #66 `web/package-lock.json` has `minimatch` (dev) `11.0.22` affected by `GHSA-p9q2-3w37-w9wr` (CVSS 5.9, fixed in `11.0.25`).
