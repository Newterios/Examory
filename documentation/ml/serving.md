# ML in production

Read this when you change a scorer, release a model, or build a feature that shows ML output to a person.

Today two Python workers exist in open pull requests: the anomaly scorer (#31, extended by #39, #40, #42, #52, #53) and the text integrity worker (#48). On main there is no running ML service. Everything under "planned" is the target design.

## Rules

1. A signal belongs to one attempt or one submission. There is no score of a person and no view that adds signals up over time.
2. A behaviour signal needs a valid [certificate](#certificates), the stored proof of its false-positive rate (FPR). Without it the state is "not enough data". Text and code similarity compares pairs, so it needs an evidence policy instead: minimum matched length, template removal and a measured number of false pairs per class.
3. Missing output is never shown as proof of honesty (FR-28).
4. ML never reads or writes grades.
5. When ML is down, handing in work, exams and grading go on. Only the shown state changes.

## Wall between ML and grades

```mermaid
flowchart LR
  E[exam and assignments] -->|events| K[(Kafka)]
  K --> S[anomaly-scorer, integrity-scorer]
  S -->|ai.risk| I[integrity-review]
  L[grading assistant] -->|proposal| W[web, teacher screen]
  I -->|signal and evidence| W
  W -->|command signed by the teacher| G[gradebook]
```

There is no arrow from a scorer, the assistant or `integrity-review` to `gradebook`. Planned controls: ML identities may publish only to `ai.risk` and `ai.analytics`, have no role in the grade database and no grading scope. `gradebook` has no right to read `ai.risk`. A test calls every grade and review route with every ML, bot, MCP and CLI identity, including tokens that act for a teacher, and expects a refusal. Another expects "permission denied" from the database. Details: [grade-ledger.md](../security/grade-ledger.md), [invariants.md](../security/invariants.md).

## Anomaly scorer

| Topic | Today, #31 | Planned |
|---|---|---|
| Work split | one process reads, scores and publishes | reading and scoring are separate; events are re-keyed by quiz and group |
| Replicas | a second one repeats the work | workers claim rows with `FOR UPDATE SKIP LOCKED` |
| Peer window | one global event-time watermark, 5 s | watermark per partition; future timestamps are capped |
| Cost of one attempt | re-reads the cohort: 0.15 s at 100 attempts, 0.97 s at 600 (review check) | features stored per attempt, peers from an index |
| Retry | an attempt is scored once | states with retry, plus a re-score job |
| Model file | Python pickle with SHA-256 | signed ONNX, or JSON for rules |

The result is written to the scorer's own database first and published through the outbox, with a `risk_id` derived from model and attempt. A repeat never creates a second signal. This already works in #31.

Input that must not become a signal: many attempts closed at one deadline, attempts with few answers, and answers that arrive in one batch after a network outage. The scorer leaves timing features out for such intervals and reports "not enough data". The batch mark needs an addition to the event contract. Extra time, a second attempt and a change of language are inputs or reasons to abstain.

Targets: signal visible within 10 s at p95 (NFR-3), measured at real event speed with 3,000 submissions in 10 minutes; model time under 50 ms for an attempt of 60 events on 4 CPU cores. In a peak, behaviour scoring goes before similarity and language-model jobs.

## States a teacher sees

| State | Meaning |
|---|---|
| pending | waits for peers or for a worker |
| not enough data | no valid certificate, small reference, too few answers, or unusable timing |
| abstained | the input cannot be judged, for example a file that does not parse |
| failed | error, will be retried or needs an operator |
| no signal | assessed, nothing above the threshold; this proves nothing |
| signal | needs a look: evidence, expected range, observed value, reference size |

A new event `ai.assessment_state` carries them (planned). Students see that analysis is used, and how to object. FR-27 also gives them released review outcomes and a way to answer. They do not see thresholds or live states. The method is public, so this is not counted as protection.

## Certificates

A certificate is stored for one model version and one scope (quiz, course or pool). It holds the method, target FPR, confidence, number of quizzes, students and groups, exact threshold, FPR by group and an expiry date. Every published behaviour signal names its certificate. A new certificate for a live model changes who is flagged, so it needs a second person, like a promotion.

- The threshold keeps its exact binary value. Rounding it through JSON can change decisions at a tie.
- The statistical guarantee needs clean, independent attempts from the same population. Real references do not fully meet this, so held-out quizzes decide whether a certificate is accepted ([plan.md](plan.md)).
- An expired or withdrawn certificate means "not enough data", never an older threshold.
- Model, reference and threshold behind a signal are kept while its review or an appeal is open, also after the model is retired.
- Confirmed cases stay in the reference by default. Teachers review only the highest scores, so removing them lowers the threshold and flags more honest students. #53 removes them today; test this before it is switched on.

## Registry and release

```mermaid
stateDiagram-v2
  [*] --> registered
  registered --> offline_approved: results and model card
  offline_approved --> shadow: signed file loads
  shadow --> advisory: certificate, second person
  advisory --> active: review precision, second person
  active --> shadow: problem
  advisory --> shadow: problem
  active --> retired
```

- A record links the file, its digest and signature, datasets, licence class, metrics, FPR by group, certificate and approver. Files are ONNX or safetensors. Pickle and `trust_remote_code` are refused.
- A model with non-commercial weights cannot be activated in a commercial deployment. This includes anything trained on EdNet.
- Shadow: the model scores real attempts, and its results go to a table that no teacher or student interface reads. #39 already stores shadow scores beside the published one.
- Advisory needs at least 20 quizzes and 200 attempts in shadow (proposed limits), a flag rate under a limit fixed in advance, a reviewed random sample of flagged and unflagged attempts, a valid certificate, FPR by group, a model card and a named approver. L1 stays in shadow at the defence if this is not met. "Advisory" is shown as a trial to teachers who agreed; "active" is shown to all teachers.
- There is no automatic training and no automatic promotion.

## Drift

A weekly job checks four things: whether new scores still look like the reference (exchangeability test), FPR by group where honest attempts are known, the share of confirmed signals with an interval, and the share of silent quizzes. It also reports, without names, how often the same student gets repeated dismissed signals. A new quiz can trigger the first test by itself, so its limit is set on earlier quizzes. An alarm sets the rule to "not enough data" and tells the model owner. Reviews measure precision. They are not training labels, because teachers review only what was flagged.

## Grading assistant (planned, L6)

- It proposes points for one criterion with a quote from the work and a reason, or it abstains. The quote must exist in the text and the points must lie in the range.
- The teacher accepts, edits or rejects each criterion. There is no "accept all". This works only in the web session of the teacher. An accepted value becomes a draft of the teacher and reaches `gradebook` through the same signed step as any grade. MCP may say how many proposals wait and give a link, without quotes or points.
- For a random 20 % of works the proposal stays hidden until the teacher has marked them. This measures how much the machine pulls the teacher.
- Student text is data. The model has no tools and no network and must answer in a fixed schema. Release test: at least 60 injection cases in three languages move the mean proposal by at most 0.02 of the scale.

## Course tutor (later, L8, see T-152)

- It searches only files published to students and answers with page links. Without a source it refuses. Quiz banks, keys, private rubric notes and hidden tests are never indexed.
- It gives hints before solutions and is opt-in for a course.
- The server closes it by the same content lock as the course material, see [exams.md](../product/exams.md#content-lock). The check runs before every message against a local table filled by exam events. If the state is unknown, the tutor is closed. Web and MCP use the same check. This keeps the LMS fair; it cannot stop an outside chatbot.
- Teachers see topics asked by at least five students, without names. Integrity services cannot read the chats.

Both features run behind one internal gateway that allows named tasks only and logs task and version without content. Student data goes only to nodes in Kazakhstan ([modal.md](modal.md)). Without a GPU they show "unavailable". Neither the gateway nor the tutor is in the agreed service list yet; this needs a decision record. The scorers are decided in [ADR-019](../architecture/decisions/ADR-019-ml-calibrated.md).
