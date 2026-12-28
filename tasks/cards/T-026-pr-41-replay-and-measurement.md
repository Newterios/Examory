# T-026 #41: replay is merged and the whole stack is measured on staging

Owner: Yerdaulet. Phase: 0. Depends on: T-017. Size: L. YouTrack: LMS-75 (related: LMS-55, LMS-34, LMS-44).

## Goal

The replay check works with a selectable model and with students who submit at the same moment. One measured run on Linux gives CPU, memory and latency of every container under load, with commit and hardware. This answers point 3 of the supervisor's feedback of 23 October.

## Read

- `ml/replay/README.md`, `ml/replay/parity.py`, `ml/replay/run.sh`
- `ml/service/benchmarks.md`
- `docs/02_requirements/technical_specification.md` (NFR-1 to NFR-3)
- `documentation/engineering/performance.md`

## Do

Part A, #41, branch `E-06-simulator-replay`, base `main`. First bring `origin/main` into the branch (`git merge origin/main`): the core, the board, the rules and the git hooks come from there.

1. `benchmarks.md` line 46 says that simulated time "was used for feature engineering only". It also decides when an attempt is scored: `ml/service/watermark.py` waits until event time passes the submission by 5 s. The replay ran about 5.3 times faster than event time, so this wait was shorter than in real life and p50 of 2.7 s cannot be reached live. Correct the sentence, state the factor, and report waiting time and scoring time separately. T-007 changed the wait, so describe the rule that is in `main`.
2. `parity.py` line 69 always takes `models["iforest"]`, line 154 expects `isolation-forest-v1`. Add `--model-key`, default from the setting of the running scorer, and take the published name from `ml/service/scoring.py`. When a shadow score exists, compare it too.
3. The parity world has no two students of one group within 5 s, so the peer features were never exercised. Add a second world with at least one copying pair, dated after the newest event on the stack. `parity.py --require-peers` fails when no such case is present.
4. Say in `benchmarks.md` that the frozen demo model flagged 159 of the 600 submitted attempts of the load world, and that the nominal rate for ordinary attempts is 5 %. Count the ordinary ones from `truth.csv`.
5. CI: `ml.replay.test_load_report` and `ml.replay.test_parity` must appear in the log. T-002 discovers all packages; `test_parity` needs `ml/service/requirements.txt`.

Part B, measurement (LMS-34):

6. Extend `resources.py` and `run.sh` to sample every container of the Compose project (cgroup v2, each 2 s), not only the scorer. Output per container: mean and p95 CPU in percent of one logical processor, mean and highest memory, restarts, and disk growth of the volumes.
7. Run on the staging machine in a separate Compose project with own volumes and own loopback ports (`docker-compose.measure.yml`). The replay needs the simulation clock, and that clock is never switched on in the staging project. Stop staging for the run or say that it was running. Both need the owner's yes. Remove the project afterwards.
8. Load script `tests/load/m4-mixed.js` for k6 through the gateway: 15 minutes, 100 users, reads and saves mixed, 20 accepted events per second, at least 10 000 events in the database before the start. Fill them with the replay.
9. Three runs: idle for 10 minutes, replay with compressed time at 20 events per second, and one run at real event speed.
10. Measure:
    - NFR-1: p95 of ordinary API calls, target 500 ms;
    - NFR-3: submission to visible signal through `GET /api/grading/v1/risks`, target 10 s at p95;
    - D5: p95 scoring time against 2 s, and sustained CPU of the scorer against 50 % of one processor. Say if the trigger fires.
11. Negative cases of LMS-44 during load: Kafka stopped for 2 minutes, scorer killed once. Afterwards every submitted attempt has exactly one final state and no signal is doubled.
12. Report `docs/06_reports/resource-measurement-2027-01.md`: tag, commit, processor, memory, kernel, Docker version, commands, tables, what was not measured. Raw files stay outside git, the report names their SHA-256. Put the summary into `documentation/engineering/performance.md`.

## Done when

- `make replay-parity` passes for the peer world. With the peer lookup broken on purpose it fails. Today it passes in both cases, because no peer exists.
- `parity.py --model-key quantile_rules` compares the rules and not the forest (unit test).
- The report has a row for every container and the three targets with "met" or "missed".
- Zero lost answers and zero double signals after the two failures.
- A second person repeats one run with the commands of the report and gets p95 within 20 %, or the report explains the difference.
- #41 is merged after the owner's yes.

## Do not

- Do not tune services during the measurement. A finding becomes a task.
- Do not use the numbers for the size of the planned cluster. The exam start with 3,000 students is T-137.
- No server name or address in the report.
