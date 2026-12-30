# GPU jobs on Modal and on our own cards

Read this before you start any job that costs money, and when you write a training script.

State on 28 December 2026: nothing here exists in the repository yet. The launcher, the volumes and the run records are planned, see the board. Prices and limits were read from the Modal pages on that date and change often: the H200 price rose from 4.54 to 4.99 dollars per hour in early December 2026.

## Account rules

- Each team member has one own workspace and logs in personally. An agent never logs in, never creates a token and never asks for one.
- Tokens stay in the local Modal config. They do not go into Git, CI, production hosts, chats or logs. GPU jobs are never started by CI.
- Before every `modal run` or `modal deploy` the agent shows the command, the GPU, the timeout and the worst-case cost, and waits for the user's yes.
- The Starter plan includes 30 dollars of compute per month for a workspace ([pricing](https://modal.com/pricing)). Check on the Usage page that the credit is there before the first run. Do not open extra workspaces to collect credit.
- Do not call Modal's hosted Model APIs. They are billed from the first token and the credit does not cover them.
- Use the vendored Modal skill for syntax. Do not run its update command.

## Budget cap

A GPU needs a payment method on file, so the cap matters. Two settings on the Usage and Billing page ([docs](https://modal.com/docs/guide/budgets)):

| Setting | Value | Effect |
|---|---|---|
| Workspace budget | 30 dollars | monthly cap on usage, counted before credits |
| Spend limit | default, which is budget minus credits, so 0 | cap on what the card pays |

Environment budgets need the Team plan. The workspace budget is therefore the only hard stop, and the launcher adds a second one:

- `--max-usd` is required. The launcher refuses a job whose worst case is above it or above the rest of the month.
- Worst case = hourly price x timeout x (retries + 1). The timeout starts again on each retry, so 10 retries of a 1-hour job can cost 11 hours.
- Timeout is 1.5 times the estimate, `max_containers` is set, and no region is chosen. A region costs 1.15 to 1.75 times more.
- An idle container is billed for 60 seconds by default. Interactive GPU sessions are avoided.

## Prices

| GPU | Memory | GPU only, dollars per hour | With 4 cores and 32 GiB | Hours for 30 dollars | Use |
|---|---|---|---|---|---|
| L40S | 48 GB | 1.99 | 2.44 | 12.3 | encoders, speech, smoke tests |
| A100 | 80 GB | 2.69 | 3.13 | 9.6 | code embeddings |
| H100 | 80 GB | 4.29 | 4.74 | 6.3 | behaviour model, language models |
| H200 | 141 GB | 4.99 | 5.43 | 5.5 | only when 80 GB is too small |

Calculated from the listed prices per second: L40S 0.000553, A100 0.000747, H100 0.001192, H200 0.001386, one CPU core 0.0000131, one GiB of memory 0.00000222. Volumes: 1 TiB per month is free, then 0.09 dollars per GiB. An H100 request may get an H200 at the same price; write `H100!` when you measure speed.

What each research line costs is in [plan.md](plan.md).

## Launcher layout (planned)

```text
ml/cloud/common.py          image from the lock file, volumes, limits, price table
ml/cloud/<experiment>.py    one app per experiment, no parameters in code
ml/cloud/configs/*.yaml     every parameter, in Git
ml/cloud/spend.csv          spend log
ml/datasets/catalogue.yaml  source, digest, licence, allowed places
```

| Volume (version 2) | Content | Mounted in training |
|---|---|---|
| `examory-data` | prepared public datasets | read-only |
| `examory-ckpt` | checkpoints | read and write |
| `examory-runs` | `run.json`, metrics, logs, exported model | read and write |

```python
@app.function(
    image=image, gpu="H100",
    volumes={"/data": data.with_mount_options(read_only=True), "/ckpt": ckpt, "/runs": runs},
    timeout=limits.timeout_s,
    retries=modal.Retries(initial_delay=0.0, max_retries=limits.retries),
    single_use_containers=True, max_containers=1,
)
def train(config: dict) -> None: ...
```

Steps for one experiment:

1. Add the dataset to the catalogue. The loader checks the digest and the allowed place.
2. Run on the laptop with a tiny model until loss falls and resume works.
3. Smoke test: 5 minutes on the target GPU. It measures speed and replaces the assumed throughput in the estimate.
4. Ask for the yes, then start with `--detach`, so a closed laptop does not stop it.
5. Import the run, compare the real cost with the estimate, write the spend log, delete checkpoints that are not needed.

## Checkpoints and preemption

GPU functions on Modal can be stopped at any time, and `nonpreemptible` does not exist for them ([docs](https://modal.com/docs/guide/preemption)). The function then starts again with the same input. One call runs at most 24 hours. The pages we read do not say whether such a stop counts as a retry, so test it with a cheap job and keep retries low for long ones.

- Every 5 minutes save model, optimiser, scheduler, random state and position in the data. Write to a temporary name, rename, then commit the Volume.
- At the start look for the last valid checkpoint and continue from it. Keep the last two and the best.
- Only one container writes one file. With parallel writers the last one wins.
- Test: stop the job by hand twice and compare the final metric with an unbroken run. Target: at most 5 minutes lost.

## Data rules

| Data | Modal | Own cards in Kazakhstan |
|---|---|---|
| public datasets, within their licence | yes | yes |
| simulator output, generated text | yes | yes |
| student work, quiz logs, grades, voice, scans, also pseudonymised | never | yes, with a legal basis |
| recordings of the team itself | no | yes, with consent |

Pseudonymised data is still personal while a key exists. The law requires personal data to be stored in Kazakhstan ([privacy.md](../security/privacy.md)), and Modal lists no region there. The catalogue marks such sets `kz_only` and the launcher stops before the upload.

- Function inputs and outputs are kept by Modal for up to 7 days, so pass only a config and paths. Starter logs live for 1 day, so write logs to the Volume.
- When a model goes to a public hub it is an extra decision. Some training libraries upload by default and copy training rows into the model card; switch this off.

## Records

Every job writes `run.json`: commit, image digest, config digest, dataset digests, seed, GPU, seconds, cost, metrics, status. A finished record never changes. A table in the thesis is generated from these records, and the command fails when a digest differs. A local importer moves records into MLflow 3.17.0 or newer on the internal network, behind a login. Cloud jobs do not know its address.

Spend log, one row per job, no billing details:

| date | person | run id | purpose | GPU | estimate, dollars | actual, dollars | left this month |
|---|---|---|---|---|---|---|---|

Target: the actual cost stays within 1.25 of the estimate after the smoke test.

## Own H200 cards

Planned. Two answers are open: who owns the cards, and where they will be. Real student data may go there only if they are in Kazakhstan. Until then student data is scored on CPU, and language-model features run on synthetic data or not at all.

Order of use when they arrive:

1. Install the same image from the same lock file and repeat one Modal run. Both must agree within the spread of seeds.
2. Inference on student data: OCR, grading proposals, tutor.
3. Fine-tuning on consented data.
4. Long training: the 100-million behaviour model with three seeds, larger graders.

If the cards never come, features that need a GPU for student data stay off, or the School provides another GPU server in Kazakhstan. L1 to L4 do not depend on the cards.

The launcher keeps the same command and the same `run.json` and sends the job to a local queue. A job with public data may use either place. The node has no route to the internet during a job with student data.
