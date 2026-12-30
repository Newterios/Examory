# T-114 A GPU run on Modal starts with one command, a spending limit and safe restarts

Owner: Yerdaulet. Phase: 5. Depends on: T-113. Size: L. YouTrack: LMS-163.

## Goal

A team member starts a GPU job with `examory-ml run`, sees the worst-case price before anything is billed, and gets a record from which every table can be rebuilt. A stopped container continues from its last checkpoint and gives the same result. Requirements: FR-373.

## Read

- `documentation/ml/modal.md`: account rules, prices, volumes, launcher layout, checkpoints, records
- `documentation/ml/plan.md`: which lines need a GPU and their estimates
- `ml/experiments/inflation/data.py`: how a present experiment handles seeds and splits
- `documentation/engineering/conventions.md`

## Do

1. Read the protocol `ml/PROTOCOL.md` and the catalogue `ml/datasets/catalogue.yaml` that T-113 has added. Follow the skill `run-gpu-training` and the Modal skill in `.agents/library/ml/`. Check client version and prices again; the figures in `modal.md` are from 28 December 2026.
2. Create `ml/cloud/common.py`: image built from a lock file and pinned by digest, volumes `examory-data` (read-only in training), `examory-ckpt`, `examory-runs`, the price table, timeout, retries, `max_containers=1`, single-use containers.
3. Create the command `examory-ml` in `ml/cloud/cli.py`: `run --config F --max-usd N`, `smoke --config F`, `import RUN`, `tables`. All parameters stand in `ml/cloud/configs/*.yaml`. Cards: L40S, A100-80, H100 (`H100!` when speed is measured) and H200.
4. Refuse before upload when: the config or the working tree has uncommitted changes, `--max-usd` is missing, the worst case is above it or above the rest of the month, or the loader of T-113 refuses a dataset. Worst case = price per hour x timeout x (retries + 1), because the timeout starts again on each retry.
5. Set the timeout to 1.5 times the estimate and never above 24 hours. Set no region.
6. `smoke` runs five minutes, measures items per second including data loading, and writes a new estimate. Only measured throughput may appear in a text; the ideal speed in the research notes is an assumption. Budget three seeds for every reported number.
7. Print command, card, timeout and worst case, then stop. The person confirms by typing the amount. There is no flag that skips this, and CI cannot start a job.
8. Write `ml/cloud/checkpoint.py`: save model, optimiser, scheduler, random states and data position every five minutes to a temporary name, rename, commit the volume. Resume from the last valid file, skip a broken one, keep the last two and the best. One container writes one file.
9. Write `run.json` with a schema: commit, image digest, config digest, dataset digests, seed, card, seconds, estimate, cost, metrics, status. A finished record never changes. Stopped and failed runs keep a record too.
10. `import` copies records into MLflow (3.17.0 or newer because of CVE-2026-116692) on the internal network behind a login. A cloud job never knows its address.
11. `tables` builds Markdown tables from run ids and fails when a digest differs or a run is missing.
12. Add `ml/cloud/spend.csv` with the columns of `modal.md` and a check that compares estimate and actual cost.

Edge cases: retry after a stop in the middle of a checkpoint, a laptop closed after `--detach`, a month that changes during a run, a price that differs from the table, two people who start at the same time.

## Done when

- [ ] Unit test: a config whose worst case is one cent above `--max-usd` is refused and no Modal call is made (fails today, there is no launcher).
- [ ] Unit test: retries of 10 and a timeout of one hour are priced as 11 hours.
- [ ] A dataset marked `student_restricted` stops the launch before any upload.
- [ ] On a small CPU model a run stopped twice gives the same loss curve as an unbroken one within 1e-6.
- [ ] Deleting a generated table and running `examory-ml tables` restores it byte for byte.
- [ ] After the owner's yes: one smoke run on an L40S writes a valid `run.json` with cost. Without the yes this line is reported as not run.
- [ ] A secret scan of the diff and the CI logs finds no token.
- [ ] MLflow answers 401 without a login and is not reachable from outside the internal network.

## Do not

- Do not log in to Modal, create a token or change a budget for a person. Each member does this in the own account.
- Do not start any paid run without a yes in the chat for that run.
- Do not use Modal's hosted model APIs, extra workspaces or a public tracking server.
- Do not send student work, quiz logs or voice to Modal, also not with pseudonyms.
