# Open pull requests

Read this when you review, fix or merge an open pull request, or when you need to know what a branch brings before you build on it.

The table holds the 36 pull requests that were open on 28 December 2026. #62 and #35 are merged, the other 34 are open and not on `main`. Newer pull requests are not in the table. The code branches were reviewed on that day, and a second check confirmed the [findings](#findings) below and added a few. For the present state run `node scripts/ai/prs.mjs`.

## How to read the table

| State | Meaning | Count |
|---|---|---|
| merged | in `main` | 2 |
| ready | no known defect, needs one review and the user's yes | 2 |
| after parent | sound, waits for the pull requests it is built on; small corrections are named | 6 |
| fix first | useful work with a defect that must be repaired in the branch | 24 |
| hold | do not merge in the present form | 2 |

- Rows stand in merge order. `tasks/merge-order.txt` holds the same order for the dry run `node scripts/ai/prs.mjs --train`.
- A blocked row stops only the rows built on it. Web, analytics, offline studies and scorer can move in parallel.
- Checks are green on 33 heads. #39, #70 and #71 are red because of the advisory GO-2026-7052 in `golang.org/x/net`; their integration job was skipped.
- No open pull request in the table has an approval. #31 has two reviews with comments. All others have no review on GitHub.
- T-006 repaired the lost events and lost sessions of #31 in its branch (#79). The row and the findings of #31 are corrected in that branch and arrive with it.
- Owner leads the task on [the board](../../tasks/BOARD.md): A = Aitbek, S = Syrym, Y = Yerdaulet. This is the author, with three exceptions: Yerdaulet repairs the scorer part of #31 and finishes #70, Aitbek finishes #58.
- `main` has CI jobs for `web/` and `analytics/` since #76. Its protection waits for T-157, see the board.

## Merge order

| PR | Brings | State | What blocks it | Owner | Task |
|---|---|---|---|---|---|
| #62 | one sentence in the AI log | merged | nothing | A | T-004 |
| #35 | stage 2 backlog, a document | merged | nothing; the board replaces its order of work | A | T-004 |
| #38 | Java code similarity, offline study | ready | review | Y | T-005 |
| #44 | indicators of AI text, offline study | ready | review | Y | T-005 |
| #31 | platform kit, auth, quizzes, grading, scorer, Compose, gateway, CI | fix first | false alarms at closing time, lost events, sessions end by a database error; contract review by all three | A, Y | T-006, T-007, T-008 |
| #69 | login limits for a shared campus address | fix first | #31; campus settings do not reach the container | A | T-008 |
| #63 | web project, login, token refresh | fix first | #31; wrong gateway port, lost sessions, no CI for `web/` | S | T-009 |
| #64 | quiz taking with timer and saving | fix first | #63; timer jumps back, failed saves are hidden | S | T-010 |
| #65 | risk list and review | fix first | #64; evidence of #42 and #48 is not readable | S | T-011 |
| #66 | interface states, accessibility checks | fix first | #65; checklist claims checks that do not exist | S | T-011 |
| #43 | courses, materials, membership | fix first | #31; `go.mod`, a change without `modules` empties the course | Y | T-012 |
| #48 | text reuse worker | fix first | #43; can name the original author as the copier | Y | T-013 |
| #70 | answers are saved while courses is down | fix first | #43, #48; other routes still wait for courses inside a transaction | Y | T-014 |
| #50 | course membership in quizzes and grading | fix first | #43, #48, #70; one odd course id breaks a whole list | Y | T-014 |
| #40 | metrics and status of the scorer | after parent | #31; log the error type | Y | T-015 |
| #42 | timing evidence for each question | after parent | #31; contract review | Y | T-015 |
| #56 | teacher grades with history | after parent | #50; a moved student loses old grades | Y | T-020 |
| #57 | review of plagiarism signals | after parent | #48, #56 | Y | T-020 |
| #71 | Garage instead of archived MinIO | fix first | red CI, the Garage test never ran there | A | T-021 |
| #58 | file uploads | fix first | #50, #71; transaction open during storage calls, upload rules of T-021 | A | T-021 |
| #59 | assignments, submissions, receipts | fix first | #58; on-time work marked late, teacher cannot open the work | Y | T-022 |
| #49 | collector of client events | fix first | #50; `go.mod`, one lookup in quizzes for each event | Y | T-023 |
| #54 | student notifications | fix first | #56, #59; tells about review decisions without a release step | Y | T-023 |
| #67 | analytics service on MongoDB | fix first | #31; live endpoints must be removed, grades never appear | S | T-024 |
| #68 | metrics and dashboard prototypes | fix first | #67; invented values in live answers | S | T-024 |
| #52 | partial and weighted attempts | fix first | #42; unfinished work alone raises an alarm | Y | T-025 |
| #53 | references for each quiz | fix first | #52; one confirmation silences the quiz | Y | T-025 |
| #41 | replay parity and load test | after parent | #31; one wrong sentence, model name is fixed in code | Y | T-026 |
| #36 | MinHash measured on PAN-PC-11 | fix first | threshold is a tie-break result, main reason of the failure missing | Y | T-027 |
| #37 | ML chapters of the thesis | after parent | #36; three passages to correct | Y | T-027 |
| #46 | Moodle export converter | fix first | the frozen reader rejects every file it writes | Y | T-028 |
| #51 | rule for score gains | fix first | the main result rests on one seed, no intervals | Y | T-029 |
| #47 | false positives by behaviour group | fix first | arrives with #51; conclusion about slow students is wrong | Y | T-029 |
| #55 | model cards | fix first | #36, #38, #51; fairness statement is wrong | Y | T-029 |
| #45 | face presence in recordings, draft | hold | accuracy was never measured | Y | T-125 |
| #39 | quantile rules as the published detector | hold | not calibrated; rebuild on #53 | Y | T-115 |

The branch `LMS-49-rule-calibration-poc` has no pull request. Its three study commits apply to `main` without conflicts and are ready. Task T-029 opens a pull request with these three commits only: the branch also contains #31 and the first commit of #39.

## Reasons for the order

```mermaid
flowchart LR
  P31["#31 core"] --> P69["#69"]
  P31 --> SC["#40, #42"] --> P52["#52"] --> P53["#53"] --> P39["#39 hold"]
  P31 --> WEB["#63 to #66"]
  P31 --> P43["#43"] --> P48["#48"] --> P50["#50 with #70"]
  P50 --> GR["#56, #57"]
  P50 --> FI["#58 with #71"] --> P59["#59"]
  GR --> P54["#54"]
  P59 --> P54
```

1. Every service, the scorer and the gateway build on #31, so its repairs come first. #69 follows at once: the limits of #31 stop a class that logs in from one address.
2. The web stack, course access and the scorer parts #40 and #42 make up the M4 scenario of 31 January 2027, so they come before everything else.
3. #43 is the source of course membership. #50 already contains the first two commits of #48, so #48 goes before it.
4. #70 and #71 repair their parents. They are merged into the branches of #50 and #58 before those reach `main`.
5. #54 reads events of #56 and #59. #49 needs the `course_id` that #50 adds to the attempt. Both change the same shared files, so one task takes them.
6. #37 cites #36. #51 contains both commits of #47: repair the study there, and #47 closes as merged. #55 cites the studies and follows them.
7. #39 is last because it needs the references of #53. Before the other scorer branches it gives the most conflicts and publishes a detector without a valid threshold.

## Traps after a merge

- Old branches have no workspace. Of the open branches in the table only #31 and #63 to #68 contain `AGENTS.md`, `tasks/`, `documentation/`, `scripts/ai/` or `.githooks/`. Bring `origin/main` into each of the others first (`git merge origin/main`), else the board, the rules and the git hooks are missing.
- Clean text, broken build. #31 needs `golang.org/x/net` 0.64.0. `courses`, `files`, `assignments`, `event-collector` and `notifications` pin 0.62.0 and stop with "updates to go.mod needed". Bring `main` into the branch, run `go mod tidy` in each module, set Go 1.26.12 in its Dockerfile, raise `pgx` from 5.13.0 to 5.14.1 or later, run CI again. The old green checks do not show this.
- Base branch. #64, #65, #66, #68, #69, #70 and #71 do not target `main`. The merge button puts them into their parent branch. This is wanted for #70 and #71. For the others merge the parent first and set the base to `main`.
- Use merge commits, as the history of `main` does. A squash gives new commits, and the branches above it then conflict with their own parents.
- Shared nginx zone. In `gateway/nginx.conf` the routes for courses, files, assignments, notifications and client events use the zone `auth_api` together with login refresh. After #69 a wave of sign-ins makes these routes answer 429. Give each new route its own zone.
- The web server hides client addresses. `web/next.config.ts` forwards all API calls, so the gateway sees one address for all users and its limits hit everybody. On a shared installation nginx stands in front and sends `/api` straight to the services.
- MinIO only together with #71. MinIO is archived upstream. #48 already adds it to Compose, #58 uses it, #71 removes it. Do not deploy or open storage to users between these merges, and never merge #58 alone.
- After #71 run `make dev-env` for the new storage keys. Files in an old MinIO volume are not moved.
- Deploy grading with #57 before the text reuse worker of #48 starts. Without #57 grading marks its signals as processed and does not store them.
- After #42 run `make anomaly-model` on every machine. An old model file works, but all reference times are empty.
- Green is not proof yet. CI on `main` has jobs for `web/` and `analytics/` since #76, but the old green checks of a branch without them do not cover these folders. CI does not start files, assignments, notifications, the collector or the text reuse worker. The pull request that brings a service adds its image and start to CI.
- More traps: [gotchas.md](../engineering/gotchas.md). Rules for branches and merging: [git.md](../engineering/git.md).

## Conflicts

A dry run on 28 December in this order gives conflicts in seven steps. All others merge without text conflicts.

| Step | Files | Resolution |
|---|---|---|
| #42 | `docs/03_architecture/events.md` | Keep all changelog paragraphs |
| #59 | `.github/workflows/ci.yml`, `scripts/dev-env.sh` | Take the Garage side, add `ASSIGNMENTS_DB_PASSWORD` to its list of upgrade keys. Checked: tests and Compose configuration pass |
| #49 | `Makefile`, `docker-compose.yml`, `events.md`, `gateway/nginx.conf` | Keep both sides; `GO_MODULES` lists all modules |
| #54 | the same without `events.md`, plus `.env.example`, `scripts/dev-env.sh`, `deploy/postgres/init-databases.sh` | Keep both databases and services. Do not bring back `FILES_S3_SECRET` and `INTEGRITY_S3_SECRET`, they belong to MinIO |
| #52 | `ml/service/README.md` | Keep the metrics text of #40 and the section about the second reader |
| #53 | `ml/service/processor.py`, `ml/service/README.md` | One constructor with metrics and references; ask for the reference first, then measure the time as in #40 |
| #39 | five files in `ml/service/` | Do not resolve by hand, rebuild the branch, see below |

## What to do with #39 and #45

#39 publishes quantile rules whose cutoff comes from the simulator. On 20 simulated quizzes with 12 % dishonest attempts it flags 25.9 % of ordinary attempts at a nominal 5 %. Keep the draft open as the base for one idea, storing the scores of both models, and rebuild it after #53. The rebuilt version takes its threshold from earlier attempts of the same quiz or from pooled quizzes, proves the bound on quizzes left out, and says "not enough data" when the reference is too small. The variant to beat is C3 of the calibration study: it flags 2.5 % and finds 13.4 % of simulated cheating. Holding #39 does not make the core calibrated: the forest of #31 flags 22.7 % on the same quizzes, so the demo must label its signals as not calibrated. See [ADR-019](../architecture/decisions/ADR-019-ml-calibrated.md) and [the ML plan](../ml/plan.md).

#45 stays a draft and is not connected to the platform. It has no measured accuracy, and every absence of one second creates a signal of medium level. It is measured first on recordings that team members make with consent; no video enters the repository. Then it is merged with the honest result, or closed if it does not work. The exam design does not depend on it, see [exam-integrity.md](../security/exam-integrity.md).

## Findings

Only the most important ones. The web findings were reproduced in a browser with a production build and a test gateway that copies the rules of #31, not with the real services. Numbers about flagged attempts come from synthetic data. Security findings are not listed, because the repository is public. The card of the task names the private note, a local file in `documentation/security/private/`; ask Aitbek for it.

| Group | File | Finding |
|---|---|---|
| Core #31 | `ml/service/scoring.py` | When a class ends at one closing time, 393 of 400 ordinary attempts are flagged, against 16 with spread end times. Automatic submit in the browser causes the same |
| Core #31 | `ml/service/watermark.py` | An event of another group closes the waiting time early, so a pair of attempts is seen from one side only |
| Core #31 | `services/platform/consumer/consumer.go` | After about 51 s of database outage an event is skipped for good. All Go consumers inherit this |
| Core #31 | `services/auth/internal/app/session.go` | A short database error ends a session |
| Web #63 | `web/src/lib/auth/context.tsx`, `api.ts` | A failed refresh signs the student out during a quiz; two tabs that refresh together lose the session |
| Web #63 | `web/src/components/auth/LoginForm.tsx` | After sign-out the sign-in form stays locked until the page is reloaded |
| Web #64 | `web/src/components/quizzes/QuizRunner.tsx` | The timer returns to the full time after leaving the page; submit ignores failed saves; arrow keys and extra ticks count as changed answers and feed the risk model |
| Courses #43 | `services/courses/internal/domain/course.go` | A change of a course without the field `modules` deletes all its materials and answers 200 |
| Courses #50 | `services/platform/courseaccess/page.go` | One course id that is not a UUID turns the whole list into 503. The M4 test data has such ids |
| Courses #70 | `services/quizzes/internal/app/service.go` | With courses frozen, saving an answer took 10 s in a local test, against 3 ms normally |
| Integrity #48 | `ml/integrity_service/engine.py` | When an author who was copied sends a second version, the signal names the copier as the source. |
| Grades #57 | `services/grading/internal/adapters/http/handler.go` | A plagiarism signal shows neither the student nor the text, so a teacher cannot decide |
| Files #59 | `services/assignments/internal/service/http.go` | The time of submission is taken after the file checks. Work sent 0.9 s before the deadline was marked late |
| Notices #54 | `services/notifications/internal/inbox/inbox.go` | A student sees every review decision, also a dismissed signal. FR-27 asks for a release step |
| Analytics #67 | `analytics/src/consumer/processor.ts`, `kafkaConsumer.ts` | Grades are stored without a student; the first start skips all earlier events |
| Analytics #67, #68 | `analytics/src/http/app.ts` | Some answers contain invented values. Merge without the live endpoints; they return with the planned analytics API |
| Scorer #52 | `ml/service/pipeline_v2.py` | Of 400 ordinary attempts with 3 of 20 answers and a timeout, the forest flags 139 |
| Scorer #53 | `ml/service/quiz_reference.py`, `processor.py` | With live references on (off by default), one confirmed signal silences the quiz until the hourly rebuild, and silent attempts look like clean ones |
| Offline #36 | `ml/integrity/results.md` | No passage under 135 tokens can pass the lowest tested limit. #48 uses the setting 0.80 and 50 tokens from this study |
| Offline #46 | `ml/moodle/convert.py` | Extra key in the event; one unanswered question stops the whole file |
| Offline #51, #47, #55 | `ml/experiments/behavior/results.md`, `ml/MODEL_CARDS.md` | The texts name slow students as the group with most false alarms of the rules. That is one seed; over 20 seeds it is fast and strong students, 7.7 % against 5.9 % |

#67 and #68 store data in MongoDB, and the planned design uses ClickHouse ([ADR-009](../architecture/decisions/ADR-009-analytics-clickhouse.md)). The metric definitions, fixtures and pages of #68 stay useful in both cases. How the present services become the planned ones is described in [migration.md](../architecture/migration.md).
