# Examory

**AI-Powered LMS Platform for Academic Integrity, Personalized Learning Analytics, and Anomaly Detection**

Разработка интеллектуальной LMS-платформы на основе ИИ для обеспечения академической добросовестности, персонализированной аналитики и выявления аномалий

Академиялық адалдықты қамтамасыз етуге, дербестендірілген оқу аналитикасына және аномалияларды анықтауға арналған жасанды интеллект негізіндегі зияткерлік LMS-платформасын әзірлеу

Diploma project, Astana IT University, School of Software Engineering, educational program **Software Engineering**, 2026–2027.

## Team

| # | Member | Group | Role and area of responsibility | GitHub |
|---|--------|-------|---------------------------------|--------|
| 1 | Kaiyrbekuly Aitbek | SE-2424 | Team lead. Platform architecture, microservices, event streaming, exam session client agent, CI/CD and deployment | [@Newterios](https://github.com/Newterios) |
| 2 | Shadiyarbek Syrym | SE-2424 | Requirements and UML modeling, UI prototypes, personalized learning analytics, student and teacher dashboards, test-variant leak detection | [@SyrymSh](https://github.com/SyrymSh) |
| 3 | Akhanov Yerdaulet | SE-2424 | ML modules: plagiarism and AI-generated text detection, behavioral anomaly detection, online proctoring, inference service | [@SuperFlyTK](https://github.com/SuperFlyTK) |

**Supervisor:** Sakhipov A.A., PhD, Assistant Professor, School of Software Engineering.

## Problem statement

Learning management systems record what students submit but not how they work. Integrity checks run late and only on text, learning analytics stop at grades and completion, and anomalies in online quizzes (unusually fast answers, synchronized submissions, leaked variants) leave traces that nobody analyses. Commercial add-ons for similarity and proctoring are closed, opaque and cannot be combined. Full proposal: [docs/01_proposal/proposal.md](docs/01_proposal/proposal.md).

**Target users:** students, teachers and academic administrators of a university; pilot context is the School of Software Engineering at AITU.

**Expected outcomes:** a deployable event-driven LMS with three explainable AI modules; measured precision, recall and false-positive rate of the integrity and anomaly modules; a pilot course scenario from submission to teacher decision with an audit trail; thesis documentation.

## Project goal

Examory is a learning management system in which every learning action of a student (submissions, quiz answers, logins, exam sessions) is collected as a stream of events. Three AI modules consume this stream:

1. **Academic integrity** — similarity of submitted texts and code, indicators of AI-generated text, online proctoring signals.
2. **Personalized learning analytics** — weak topics, material recommendations, group risk dashboards for teachers, rubric-based recommended grades.
3. **Anomaly detection** — unusual answer timing and patterns, synchronous submissions, sudden score jumps, suspicious processes during exams.

All AI outputs are **risk signals, not verdicts**. The final decision on any violation remains with the teacher (human-in-the-loop).

## Architecture overview

Event-driven architecture. See [docs/03_architecture/architecture.md](docs/03_architecture/architecture.md) and the event contract in [docs/03_architecture/events.md](docs/03_architecture/events.md).

| Layer | First step (MVP) | Target (planned) |
|-------|------------------|------------------|
| Platform services | Go, one service per area, REST | Go, modular core plus separate services, REST outside, Connect inside |
| Web client | Next.js, TypeScript | the same, with the session on its server |
| Analytics module | Node.js / Express, MongoDB, Chart.js / Recharts | Node.js, ClickHouse |
| ML services | Python (scikit-learn, PyTorch, OpenCV, MediaPipe) | the same |
| Exam session client agent | Go, Windows API (WMI) | the same |
| Data | PostgreSQL, MongoDB, Redis | PostgreSQL, ClickHouse, Valkey |
| Event bus | Apache Kafka | the same, three brokers |
| Object storage | MinIO, replaced by Garage in open pull request #71 | managed S3 storage in Kazakhstan |
| Infrastructure | Docker Compose, Nginx (API gateway), GitHub Actions | Kubernetes, Envoy Gateway, Argo CD; Compose on a laptop |

On 30 December 2026 `main` holds documents, the simulator and offline ML. The services are in open pull requests. Reasons for the target: [decision records](documentation/architecture/decisions/README.md).

## Documentation map

| Component | Document |
|-----------|----------|
| Project proposal and scope | [docs/01_proposal/proposal.md](docs/01_proposal/proposal.md) |
| Evidence of relevance (user interviews) | [docs/07_analysis/user_research.md](docs/07_analysis/user_research.md) |
| Literature review | [docs/05_literature/](docs/05_literature/) |
| Existing system comparison | [docs/07_analysis/existing_systems.md](docs/07_analysis/existing_systems.md) |
| Technology comparison | [docs/07_analysis/technology_comparison.md](docs/07_analysis/technology_comparison.md) |
| Requirements specification | [docs/02_requirements/](docs/02_requirements/) |
| Architecture and diagrams | [docs/03_architecture/](docs/03_architecture/), [docs/04_uml/](docs/04_uml/) |
| UX / prototype | [docs/04_uml/prototypes/](docs/04_uml/prototypes/), ML baselines in [ml/](ml/), reference prototype EduLMS: https://github.com/Newterios/educationalLMS |
| Verification and evaluation plan | [docs/08_verification/verification_plan.md](docs/08_verification/verification_plan.md) |
| Project management and risks | [docs/09_project_management/project_management.md](docs/09_project_management/project_management.md) |
| Supervisor feedback | [docs/10_supervisor_feedback.md](docs/10_supervisor_feedback.md) |
| Research article (draft) and its experiment | [docs/11_paper/manuscript.md](docs/11_paper/manuscript.md), [ml/experiments/inflation/](ml/experiments/inflation/), behaviour simulator [sim/](sim/), EdNet calibration [ml/ednet/](ml/ednet/) |
| Stage reports | [docs/06_reports/pre-defense-1.md](docs/06_reports/pre-defense-1.md) |

## Repository structure

```
docs/
  01_proposal/        project proposal and scope
  02_requirements/    technical specification, glossary, user stories
  03_architecture/    architecture description, event contract
  04_uml/             C4 context and component, use case, data model, sequence diagrams (PlantUML + PNG), UX prototypes
  05_literature/      literature reviews, publication table, sources.bib
  06_reports/         stage reports (pre-defense-1, ...)
  07_analysis/        user research, existing system and technology comparisons
  08_verification/    verification and evaluation plan
  09_project_management/  milestones, responsibilities, risks
  10_supervisor_feedback.md
  11_paper/           article draft, supplements, verified bibliography, conference version (sist2027/)
documentation/        living engineering knowledge and the planned design, start at documentation/README.md
tasks/                task board and task cards
AGENTS.md, .agents/   instructions and skills for AI coding tools; .claude/ is the Claude Code part
services/             Go microservices of the platform core (one folder per service)
analytics/            personalized learning analytics module
ml/                   ML experiments, notebooks, model training and inference services
sim/                  behaviour-level quiz simulator (Go): honest learner model, cheating mechanisms, paired worlds
.github/workflows/    CI
docker-compose.yml    local infrastructure (PostgreSQL, MongoDB, Redis, Kafka, MinIO)
```

## Project status

| Stage | Period | Deliverables | Status |
|-------|--------|--------------|--------|
| 1. Analysis and design | Oct – Nov 2026 | Proposal, user research, literature review, system and technology comparisons, technical specification, architecture, diagrams, UX mockups, verification plan, project management, supervisor review | **submitted 24 Oct 2026 (tag `pre-defense-1`)**; supervisor approval checkpoint M3 on 30 Nov |
| 2. MVP | Dec 2026 – Jan 2027 | Platform core and event bus, analytics dashboard prototypes, baseline plagiarism and anomaly models, draft chapters 1–2 | planned |
| 3. Integration | Feb – Mar 2027 | AI modules integrated with the platform, recommendations, exam client agent, proctoring, test-variant leak detection, experiments | planned |
| 4. Evaluation | Apr 2027 | Testing, false-positive evaluation, pilot course scenario, full thesis text | planned |
| 5. Defense | May 2027 | Pre-defense, corrections, presentation and demo | planned |

Detailed stage reports: [docs/06_reports](docs/06_reports).

## Task tracking

New tasks are cards on [tasks/BOARD.md](tasks/BOARD.md); YouTrack, project key `LMS`, mirrors the board. Stage-1 tasks are listed in `scripts/youtrack_seed.py` and in [docs/06_reports/pre-defense-1.md](docs/06_reports/pre-defense-1.md). Every branch and commit references a task ID, e.g. `LMS-6: add use case diagram`.


YouTrack: project [LMS](https://examory.youtrack.cloud/projects/LMS) · [Kanban board](https://examory.youtrack.cloud/agiles/204-1/current) · [issues](https://examory.youtrack.cloud/issues?q=project:%20LMS)

## Workflow

- One task = one card in `tasks/` = one branch (`T-012-pr-43-courses`) = one pull request into `main`.
- Commit messages start with the task ID.
- Every pull request into `main` requires passing CI checks, resolved review threads and at least one approval from another team member (rules in `.github/rulesets/main.json`, applied after owner approval; contract changes in `docs/03_architecture/events.md` and `docs/03_architecture/schemas/` require all three members by team rule).
- Diagrams are stored as PlantUML source plus exported PNG; documents are written in Markdown, DOCX/PDF are exported only for submission.

## How to run and test

The platform core is under development (stage 2). What runs today:

```bash
# local infrastructure: PostgreSQL, MongoDB, Redis, Kafka, Kafka UI (localhost:8080), MinIO
docker compose up -d

# ML baselines (Python 3.12)
python -m pip install -r ml/requirements.txt
python ml/datasets/generate_quiz_behavior.py --students 2000 --seed 42 --output ml/datasets/raw/quiz.csv
python -m ml.anomaly.split --csv ml/datasets/raw/quiz.csv --seed 42
python -m ml.anomaly.train --csv ml/datasets/raw/quiz.csv
python -m ml.anomaly.evaluate --csv ml/datasets/raw/quiz.csv --bootstrap 1000
python -m unittest discover -s ml/tests -v
```

Details: [ml/anomaly/README.md](ml/anomaly/README.md), [ml/integrity/README.md](ml/integrity/README.md). Service-specific instructions will be added to each service's README as they appear.

### Platform (stage 2)

Go services `auth`, `quizzes` and `grading` on the shared kit `services/platform`, plus the Python anomaly scorer `ml/service` (Go 1.26; the toolchain is fetched automatically by `go`). Secrets live in a git-ignored `.env`.

```bash
make dev-env                       # once: .env with random dev secrets (bootstrap admin password inside)
docker compose up -d --build       # infra + auth + quizzes + Nginx gateway on http://127.0.0.1:8000
curl -s http://127.0.0.1:8000/api/auth/.well-known/jwks.json

make test                          # go test -race for platform, auth, quizzes
make integration                   # against the compose Postgres/Redis/Kafka (needs `make infra` or the stack)
make vet fmt vuln                  # go vet, gofmt check, govulncheck
```

Gateway routes: `/api/auth/...` → `auth` (login, refresh, logout, users, groups, JWKS), `/api/quizzes/...` → `quizzes` (quizzes, attempts, answers, submit), `/api/grading/...` → `grading` (risk signals, reviews). Events go to Kafka (`lms.users`, `lms.quizzes`; Kafka UI on `127.0.0.1:8080` if started). Details, API tables and the security model: [services/platform/README.md](services/platform/README.md), [services/auth/README.md](services/auth/README.md), [services/quizzes/README.md](services/quizzes/README.md). Event JSON Schemas: [docs/03_architecture/schemas/](docs/03_architecture/schemas/).

### M4 scenario end to end (quiz → anomaly → teacher review)

One command sequence (Docker; Go 1.26 only for the test):

```bash
make m4      # .env secrets (adds missing keys to an existing .env), trains the demo anomaly model in its image
             # (ml/service/model/, SHA-256 pinned in .env), builds and starts auth, quizzes (research
             # overlay: simulation clock on, quizzes also on 127.0.0.1:8001), grading, anomaly-scorer, gateway
make e2e     # the M4 test: provisions users, replays 10 students, waits for risks, reviews, checks Kafka
docker compose -f docker-compose.yml -f docker-compose.research.yml down   # stop (volumes are kept)
```

What `make e2e` walks through (and what you can do by hand through `http://127.0.0.1:8000`):

1. The admin (`AUTH_BOOTSTRAP_ADMIN_*` in `.env`) creates a teacher, a `system` replay account, a group and 10 students (`/api/auth/v1/users`, `/api/auth/v1/groups`).
2. The teacher creates, publishes and assigns a 20-question quiz (`/api/quizzes/v1/quizzes`). Each question is worth 1 point, which the frozen anomaly pipeline requires.
3. The `system` account replays the students directly against quizzes with `X-Sim-Time` / `X-Act-As-User`, so 40 minutes of quiz activity takes seconds. Eight answer at a human pace; `fastA` and `fastB` answer every question in under a second, give identical answers and submit 0.4 s apart.
4. `anomaly-scorer` consumes `lms.quizzes`, waits for the 5-second event-time watermark, scores with the frozen Isolation Forest and publishes `risk.behavior_anomaly` to `ai.risk`. In the recorded runs, exactly the two crafted attempts were flagged (`high`).
5. `grading` stores the signals. The teacher lists them (`GET /api/grading/v1/risks?quiz_id=…`), opens the evidence (`GET /api/grading/v1/risks/{id}`, which returns an ETag), confirms one and dismisses the other (`POST …/review` with `If-Match` and `Idempotency-Key`). `risk.reviewed` appears on `lms.grades`.
6. Checks: a student gets 403 on every risk route; the student's quiz result is unchanged by the review (FR-26); re-delivering the same Kafka records creates no duplicate signal, review or stored event.

The simulation clock and the direct quizzes port exist only in `docker-compose.research.yml`; never use that overlay in production. The anomaly model is a pickle: build it yourself (`make anomaly-model`); see [ml/service/README.md](ml/service/README.md) and [services/grading/README.md](services/grading/README.md).

Existing volumes created with the old hard-coded passwords keep those passwords; run `docker compose down -v` once (this deletes local data) or set the old values in `.env`.

## Reference prototype

EduLMS (https://github.com/Newterios/educationalLMS) is a pre-diploma LMS prototype by Kaiyrbekuly A. (Go microservices, Nginx gateway, JWT with Redis, RBAC, Kafka, MinIO, CI/CD). It serves as the architectural reference for Examory; the diploma platform is reimplemented from scratch around the event-driven design in `docs/03_architecture/`.

## Licence

The source code of this repository is released under the MIT License (see [LICENSE](LICENSE)).

Exceptions:

- Files derived from the EdNet data set (`ml/ednet/calibration.json`, `ml/ednet/calibration_report.md`, and the EdNet tables, figures and stage outputs under `ml/experiments/inflation/`) are distributed under CC BY-NC 4.0, the licence of EdNet (Choi et al., AIED 2020).
- The documents under `docs/`, including the article in `docs/11_paper/`, are not covered by the MIT License; all rights are reserved by the authors.
- `docs/04_uml/prototypes/assets/` contains Lucide icons under their own licence (see `Lucide-LICENSE.txt` there).
