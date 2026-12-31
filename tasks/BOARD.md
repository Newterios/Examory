# Task board

One session does one task. Statuses: todo, doing, review, blocked, done, later. Change the status in the same commit as the work. Order inside a phase is the suggested order; a task can start when its dependencies are done. Exception in phase 0: the fix of an open pull request can be prepared on its own branch at once, only the merge waits for the dependency. Ids stay forever.

YouTrack (project `LMS`) mirrors this board. The number is named in the card. When the two differ, this board is right.

## Phase 0. Land what exists and show the M4 scenario

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-001](cards/T-001-agent-workspace.md) | Agent workspace (documents, skills, hooks, board) is in main | Aitbek | done | nothing | M |
| [T-002](cards/T-002-protect-main-and-ci.md) | Main is protected and CI also checks web, analytics and supply chain | Aitbek | review | T-001 | M |
| [T-003](cards/T-003-architecture-record-and-privacy.md) | Target architecture and wider scope are recorded, personal data is out of the repository | Aitbek | done | T-001 | M |
| [T-004](cards/T-004-pr-62-35-documents.md) | #62 and #35: AI log wording and stage-2 backlog are merged | Aitbek | done | T-002 | S |
| [T-005](cards/T-005-pr-38-44-offline-studies.md) | #38 and #44: code winnowing and AI-text studies are merged | Yerdaulet | todo | T-002 | S |
| [T-006](cards/T-006-pr-31-core-fixes.md) | #31: session, admin and event-consumer defects of the Go core are fixed | Aitbek | review | T-001 | L |
| [T-007](cards/T-007-pr-31-scorer-fixes.md) | #31: the scorer stops flagging classes that finish at a common deadline | Yerdaulet | review | T-001 | L |
| [T-008](cards/T-008-pr-31-69-merge-core.md) | #31 and #69: the platform core with campus login limits is merged | Aitbek | doing | T-002, T-006, T-007 | M |
| [T-009](cards/T-009-pr-63-web-login.md) | #63: web login keeps the session through network errors, two tabs and sign-out | Syrym | todo | T-008 | M |
| [T-010](cards/T-010-pr-64-quiz-screen.md) | #64: the quiz screen shows the server time and never hides an unsaved answer | Syrym | todo | T-009 | L |
| [T-011](cards/T-011-pr-65-66-risk-review-a11y.md) | #65 and #66: risk review shows all evidence and the accessibility claims are true | Syrym | todo | T-010 | L |
| [T-012](cards/T-012-pr-43-courses.md) | #43: courses service compiles on the new core and respects course status | Yerdaulet | todo | T-008 | M |
| [T-013](cards/T-013-pr-48-text-overlap.md) | #48: text overlap never accuses the author and says what it did not check | Yerdaulet | todo | T-012 | L |
| [T-014](cards/T-014-pr-50-70-course-access.md) | #50 and #70: access follows course membership and answers are saved when courses is down | Yerdaulet | todo | T-013 | L |
| [T-015](cards/T-015-pr-40-42-scorer-evidence.md) | #40 and #42: scorer metrics, processing status and per-question evidence are merged | Yerdaulet | review | T-008 | M |
| [T-016](cards/T-016-m4-course-page.md) | Student opens a course and starts its quiz in the web client | Syrym | todo | T-011, T-012 | M |
| [T-017](cards/T-017-staging.md) | Staging runs main with TLS, backups and one restored copy | Aitbek | todo | T-008, T-009 | L |
| [T-018](cards/T-018-m4-e2e-in-ci.md) | The M4 scenario and its refusals run in CI in a real browser | Aitbek | todo | T-014, T-015, T-016 | L |
| [T-019](cards/T-019-m4-demo.md) | M4 demo works on staging and is recorded | Aitbek | todo | T-017, T-018 | M |
| [T-020](cards/T-020-pr-56-57-grades-and-signals.md) | #56 and #57: teacher grades and plagiarism signals are merged | Yerdaulet | todo | T-014 | M |
| [T-021](cards/T-021-pr-58-71-files-garage.md) | #58 and #71: file uploads run on Garage, MinIO is gone | Aitbek | todo | T-014 | L |
| [T-022](cards/T-022-pr-59-assignments.md) | #59: assignments give a fair receipt and the teacher can open the work | Yerdaulet | todo | T-011, T-020, T-021 | L |
| [T-023](cards/T-023-pr-49-54-client-events-inbox.md) | #49 and #54: client events and the student inbox are merged together | Yerdaulet | todo | T-020, T-022 | L |
| [T-024](cards/T-024-pr-67-68-analytics-core.md) | #67 and #68: analytics consumer and metric engine are merged without the live endpoints | Syrym | todo | T-008 | L |
| [T-025](cards/T-025-pr-52-53-partial-attempts-references.md) | #52 and #53: partial attempts and per-quiz references are merged with an honest state | Yerdaulet | todo | T-015 | L |
| [T-026](cards/T-026-pr-41-replay-and-measurement.md) | #41: replay is merged and the whole stack is measured on staging | Yerdaulet | todo | T-017 | L |
| [T-027](cards/T-027-pr-36-37-reuse-study-chapter.md) | #36 and #37: the text reuse study and the ML chapter tell the real reason for zero recall | Yerdaulet | todo | T-002 | M |
| [T-028](cards/T-028-pr-46-moodle-converter.md) | #46: Moodle exports convert into files that the frozen pipeline accepts | Yerdaulet | todo | T-002 | M |
| [T-029](cards/T-029-pr-47-51-55-behaviour-studies.md) | #51 (contains #47) and #55: behaviour studies use 20 seeds and the model cards match them | Yerdaulet | todo | T-005, T-027 | L |
| [T-157](cards/T-157-git-history-cleanup.md) | The git history is cleaned by the plan of T-003 | Aitbek | doing | T-003 | M |

## Phase 1. Foundations

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-030](cards/T-030-images-compose-db-roles.md) | Current pinned images, Compose profiles and separate database roles | Aitbek | todo | T-003, T-008, T-018 | L |
| [T-031](cards/T-031-contracts-events-openapi.md) | Event schemas and OpenAPI files are complete and checked in CI | Yerdaulet | todo | T-022, T-023, T-024 | L |
| [T-032](cards/T-032-event-identity-and-relay.md) | Each service has its own Kafka identity and one failing key cannot stop the outbox | Aitbek | todo | T-030 | L |
| [T-033](cards/T-033-core-with-courses.md) | One Go service core with strict module walls runs courses | Aitbek | todo | T-012, T-014, T-030 | L |
| [T-034](cards/T-034-core-assignments-notifications.md) | Assignments and notifications are modules of core | Yerdaulet | todo | T-022, T-023, T-033 | M |
| [T-035](cards/T-035-split-gradebook-integrity-review.md) | Grades and risk signals live in two services | Yerdaulet | todo | T-020, T-030, T-032 | L |
| [T-158](cards/T-158-sign-in-records-and-limits.md) | Sign-in follows written rules for records, sessions and keys | Aitbek | todo | T-008 | M |
| [T-036](cards/T-036-keycloak-identity.md) | People sign in through Keycloak with passkeys and step-up | Aitbek | todo | T-030 | L |
| [T-037](cards/T-037-people-module.md) | Module people holds accounts, roles with scope and groups, the old auth is retired | Aitbek | todo | T-033, T-036, T-038, T-039, T-158 | L |
| [T-038](cards/T-038-web-session-server.md) | The browser holds one HttpOnly cookie and no token | Syrym | todo | T-011, T-036 | L |
| [T-039](cards/T-039-internal-tokens-channels.md) | Every service refuses MCP, CLI, bot and Mini App tokens until a route opts in | Aitbek | todo | T-033, T-036 | L |
| [T-040](cards/T-040-openfga-relations.md) | Access follows course, group, office and delegation relations | Aitbek | todo | T-035, T-037 | L |
| [T-041](cards/T-041-rights-matrix-cedar.md) | A rights matrix as data drives Cedar denials and refusal tests | Aitbek | todo | T-035, T-039 | L |
| [T-042](cards/T-042-grade-ledger.md) | Published grades form an append-only hash-chained ledger | Aitbek | todo | T-035 | L |
| [T-043](cards/T-043-signed-grade-publishing.md) | A grade is published only with a teacher passkey over the exact command | Aitbek | todo | T-038, T-041, T-042 | L |
| [T-044](cards/T-044-grade-correction-rollback.md) | A correction needs a reason and a second person, a wrong batch can be rolled back | Yerdaulet | todo | T-043 | M |
| [T-045](cards/T-045-route-file-hosts-limits.md) | One route file defines hosts, clients and limits of the gateway | Aitbek | todo | T-023, T-026 | L |
| [T-046](cards/T-046-cluster-manifests-signed-images.md) | The same signed images run in Compose and in a local Kubernetes cluster | Aitbek | todo | T-002, T-030 | L |
| [T-047](cards/T-047-personal-data-file.md) | Questions to the university and rules for personal data are ready before real data is used | Syrym | todo | T-003 | M |
| [T-048](cards/T-048-exam-preparation.md) | Service exam prepares attempts and encrypted papers before the start | Aitbek | todo | T-031, T-039 | L |
| [T-049](cards/T-049-exam-answer-log.md) | The server accepts a repeatable log of answers from an unreliable client | Aitbek | todo | T-048 | L |
| [T-155](cards/T-155-skills-for-remaining-tools.md) | Skills for the remaining tools are found, read and pinned, or the reason for none is written | Aitbek | done | T-001 | M |

## Phase 2. Academic domain

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-050](cards/T-050-academic-calendar.md) | A registrar builds a trimester calendar with weeks, holidays and moved days | Yerdaulet | todo | T-033 | M |
| [T-051](cards/T-051-course-runs-syllabus-model.md) | Approved course versions, runs, groups and enrolments have one structured model | Aitbek | todo | T-037, T-050 | L |
| [T-052](cards/T-052-timetable-real-lessons.md) | Recurring lessons become dated lessons without clashes or holiday lessons | Aitbek | todo | T-050, T-051 | L |
| [T-053](cards/T-053-scheme-assignments-rubrics.md) | Every assignment shows its criteria, points and defence part before work starts | Yerdaulet | todo | T-034, T-051 | L |
| [T-054](cards/T-054-policy-resolver-explain.md) | One resolver computes each date and rule for a student and explains why | Aitbek | todo | T-052, T-053 | L |
| [T-055](cards/T-055-change-sets.md) | Every configuration edit is a change set with diff, approval and undo | Aitbek | todo | T-040, T-043, T-054 | L |
| [T-056](cards/T-056-attendance-record.md) | Attendance is append-only and its percentage explains itself | Yerdaulet | todo | T-041, T-052 | L |
| [T-057](cards/T-057-resumable-uploads.md) | Large files upload in parts and resume after a lost connection | Aitbek | todo | T-021, T-031 | L |
| [T-058](cards/T-058-file-quarantine-sandbox.md) | No uploaded file can be opened before a sandboxed check says it is safe | Yerdaulet | todo | T-057 | L |
| [T-059](cards/T-059-absence-service.md) | The dean's office decides an excuse and issues an order, certificates stay locked away | Yerdaulet | todo | T-041, T-047, T-051, T-058 | L |
| [T-060](cards/T-060-defence-draw-core.md) | Core module defence creates places from lessons with the tested draw rules | Aitbek | todo | T-052, T-053, T-054 | L |
| [T-061](cards/T-061-defence-signup-draw.md) | Students rank defence days and a verifiable draw gives the places | Aitbek | todo | T-060 | L |
| [T-062](cards/T-062-defence-live-and-rebooking.md) | A teacher runs the defence queue and an excused student gets a new place | Yerdaulet | todo | T-061 | L |
| [T-063](cards/T-063-order-effects.md) | One accepted order corrects attendance, deadlines and the defence place | Yerdaulet | todo | T-055, T-056, T-059, T-062 | M |
| [T-064](cards/T-064-rubric-grades-submissions.md) | A teacher grades submission and defence by criterion, automatic points stay proposals | Yerdaulet | todo | T-043, T-053, T-062 | L |
| [T-065](cards/T-065-admission-fx-appeals.md) | Admission, FX retake, appeals and grade questions have a visible path and a person who decides | Yerdaulet | todo | T-063, T-064 | L |
| [T-066](cards/T-066-csv-import.md) | Rosters, groups and the timetable are imported from CSV with a visible diff | Yerdaulet | todo | T-037, T-052, T-055 | M |
| [T-067](cards/T-067-clean-copies-previews-delivery.md) | Files open fast as clean copies from a separate host | Yerdaulet | todo | T-045, T-058 | L |
| [T-068](cards/T-068-code-task-package-judge.md) | A code or SQL task is a folder that a teacher tests locally | Aitbek | todo | T-031, T-053 | L |
| [T-069](cards/T-069-search.md) | Search finds courses, people and rooms in three languages | Aitbek | todo | T-040, T-052 | M |

## Phase 3. Student and teacher experience

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-070](cards/T-070-web-workspace-languages.md) | Web workspace with three apps, a generated API client and three languages | Syrym | todo | T-031, T-038 | L |
| [T-071](cards/T-071-design-directions.md) | Three design directions on real screens, the owner picks one | Syrym | todo | T-070 | M |
| [T-072](cards/T-072-design-system.md) | The chosen direction is a tested set of tokens and components | Syrym | todo | T-071 | L |
| [T-073](cards/T-073-views-names-search-live.md) | Screens get names and live updates from one place | Syrym | todo | T-040, T-054, T-069, T-070 | L |
| [T-074](cards/T-074-home-agenda-calendar-feed.md) | A student sees today, what is due and why, also in a calendar app | Syrym | todo | T-072, T-073 | L |
| [T-075](cards/T-075-course-page.md) | One course page holds weeks, materials, lectures, quizzes and grades | Syrym | todo | T-053, T-056, T-074 | L |
| [T-076](cards/T-076-syllabus-editor-pdf.md) | A teacher fills the syllabus once, the PDF is printed from the same data | Syrym | todo | T-055, T-072 | L |
| [T-077](cards/T-077-group-matrix-change-review.md) | A teacher changes differences between groups and single students in one table and sees the effect first | Syrym | todo | T-055, T-060, T-072 | L |
| [T-078](cards/T-078-assignment-page-upload.md) | A student knows what to hand in and sees a clear receipt | Syrym | todo | T-053, T-057, T-058, T-074 | L |
| [T-079](cards/T-079-office-desk-request-centre.md) | Excuses, appeals and retakes are handled on one desk without paper | Syrym | todo | T-063, T-065, T-074 | L |
| [T-080](cards/T-080-defence-screens-student.md) | A student chooses defence days, sees the place and can check the draw | Syrym | todo | T-061, T-062, T-074 | L |
| [T-081](cards/T-081-defence-desk-teacher.md) | A teacher runs the queue and grades by rubric on one screen | Syrym | todo | T-064, T-072, T-073 | L |
| [T-082](cards/T-082-gradebook-screens.md) | A teacher enters, checks, signs and exports grades at spreadsheet speed | Syrym | todo | T-044, T-064, T-072, T-073 | L |
| [T-083](cards/T-083-attendance-screens.md) | A teacher marks attendance in the lesson, a student sees how the percentage is made | Syrym | todo | T-056, T-072, T-073 | L |
| [T-084](cards/T-084-pdf-comments.md) | A teacher comments on the exact place of a PDF and ties it to a criterion | Syrym | todo | T-064, T-072, T-067 | L |
| [T-085](cards/T-085-code-puzzles-and-uml.md) | Code puzzles and UML diagrams work in the browser | Syrym | todo | T-053, T-088 | L |
| [T-086](cards/T-086-exam-client-offline.md) | A student loses the network during an exam and loses no answer | Syrym | todo | T-049, T-072 | L |
| [T-087](cards/T-087-item-type-registry.md) | Seven question types share one server interface and a wrong question can be corrected | Aitbek | todo | T-043, T-049 | L |
| [T-088](cards/T-088-question-screens.md) | Students answer and teachers build the seven question types on accessible screens | Syrym | todo | T-086, T-087 | L |
| [T-089](cards/T-089-question-bank-import.md) | A teacher keeps a question bank, draws equal variants and imports old questions | Yerdaulet | todo | T-058, T-087 | L |
| [T-154](cards/T-154-free-and-file-answers.md) | Free and file answers in a quiz are scored by the teacher by criteria | Aitbek | todo | T-064, T-067, T-087, T-088 | L |
| [T-090](cards/T-090-registrar-desk.md) | A registrar manages calendar, timetable, rooms, people and groups on one desk | Syrym | todo | T-066, T-072, T-073 | L |
| [T-091](cards/T-091-coderun-service.md) | Code drafts, runs and signed results have a service of their own | Yerdaulet | todo | T-055, T-064, T-068 | L |
| [T-092](cards/T-092-firecracker-judge-node.md) | Each program runs in its own microVM without a network card | Aitbek | todo | T-091 | L |
| [T-093](cards/T-093-student-code-page.md) | A student writes, runs and submits code on one page, also without a stable network | Syrym | todo | T-072, T-091 | L |
| [T-094](cards/T-094-teacher-code-pages.md) | A teacher builds a code task in a form and sees where a group is stuck | Syrym | todo | T-093 | L |
| [T-156](cards/T-156-search-in-materials.md) | A student finds a word inside the released files of a course | Yerdaulet | todo | T-067, T-069, T-075 | M |

## Phase 4. Command line, MCP, Telegram, notifications

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-095](cards/T-095-mcp-servers-signin.md) | Two official MCP servers accept known AI clients through Keycloak | Aitbek | todo | T-036, T-039, T-045 | L |
| [T-096](cards/T-096-content-lock-exams.md) | AI clients cannot read course content of a student during an open quiz | Aitbek | todo | T-039, T-049 | M |
| [T-097](cards/T-097-mcp-student-tools.md) | A student asks an assistant for dates, news and own results and books a defence | Yerdaulet | todo | T-057, T-063, T-073, T-075, T-080, T-095, T-096 | L |
| [T-098](cards/T-098-mcp-teacher-tools.md) | A teacher prepares course changes with an assistant and approves them on the web | Aitbek | todo | T-077, T-095 | L |
| [T-099](cards/T-099-examoryctl.md) | A teacher or registrar manages a course as files with examoryctl | Aitbek | todo | T-055, T-066, T-068, T-077 | L |
| [T-100](cards/T-100-notification-engine.md) | People get each important message once, at the right time | Yerdaulet | todo | T-034, T-054, T-063, T-075 | L |
| [T-101](cards/T-101-telegram-service.md) | The Telegram bot is linked safely and only rings the doorbell | Aitbek | todo | T-036, T-039, T-045, T-047, T-100 | L |
| [T-102](cards/T-102-channels-and-connected-apps.md) | Users choose channels and control connected apps on one page | Syrym | todo | T-074, T-095, T-101, T-105 | L |
| [T-103](cards/T-103-telegram-defence.md) | A student signs up for a defence inside Telegram with the same rules as the web | Syrym | todo | T-080, T-101 | L |
| [T-104](cards/T-104-protected-data-suite.md) | Tests prove that no client except the web can touch grades or integrity data | Yerdaulet | todo | T-097, T-098, T-099, T-103 | L |
| [T-105](cards/T-105-web-push-and-email.md) | Messages arrive by web push and e-mail when Telegram is down | Syrym | todo | T-070, T-100 | L |
| [T-106](cards/T-106-prompt-injection-evaluation.md) | Prompt attacks through course text are measured on several AI models | Yerdaulet | todo | T-097, T-098 | M |

## Phase 5. ML and analytics

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-110](cards/T-110-analytics-clickhouse-api.md) | Analytics runs on ClickHouse behind an API with course scope | Syrym | todo | T-024, T-031, T-040 | L |
| [T-111](cards/T-111-learning-dashboards.md) | Students see progress and teachers see who needs help, separate from integrity signals | Syrym | todo | T-056, T-062, T-074, T-110 | L |
| [T-112](cards/T-112-learning-signals.md) | Recommendations, group risk, variant leak and weak questions are computed and published | Syrym | todo | T-089, T-100, T-110 | L |
| [T-113](cards/T-113-ml-protocol-datasets.md) | ML questions, metrics and data licences are fixed before the first new run | Yerdaulet | todo | T-029 | M |
| [T-114](cards/T-114-modal-launcher.md) | A GPU run on Modal starts with one command, a spending limit and safe restarts | Yerdaulet | todo | T-113 | L |
| [T-115](cards/T-115-pr-39-calibrated-rules.md) | #39: the rules detector keeps its false-positive rate on an unseen quiz or stays silent | Yerdaulet | todo | T-025, T-113 | L |
| [T-116](cards/T-116-model-registry-scorer.md) | The scorer runs in several copies and hides models that are not approved | Aitbek | todo | T-032, T-035, T-049, T-115 | L |
| [T-117](cards/T-117-behaviour-sequence-model.md) | A trained behaviour model is compared honestly with the simple rules | Yerdaulet | todo | T-114, T-115 | L |
| [T-118](cards/T-118-text-reuse-multilingual.md) | Text reuse is found by matched passages with readable spans | Yerdaulet | todo | T-027, T-067, T-116 | L |
| [T-119](cards/T-119-code-similarity-service.md) | Similar code is shown with aligned lines and few false pairs per task | Yerdaulet | todo | T-091, T-114, T-116 | L |
| [T-120](cards/T-120-released-outcomes-and-replies.md) | A student sees a released outcome, explains and objects | Yerdaulet | todo | T-035, T-100 | M |
| [T-121](cards/T-121-review-desk.md) | A teacher understands a signal and its limits in one view and decides with a reason | Syrym | todo | T-072, T-116, T-118, T-119, T-120 | L |
| [T-122](cards/T-122-exam-sessions-service.md) | A monitored exam starts only after recorded consent and ends cleanly | Yerdaulet | todo | T-041, T-047, T-049 | L |
| [T-123](cards/T-123-exam-monitoring-screens.md) | Students see what is monitored, teachers see one timeline per exam | Syrym | todo | T-086, T-122 | L |
| [T-124](cards/T-124-exam-agent-and-seb.md) | A small Windows agent does five announced checks | Aitbek | todo | T-122 | L |
| [T-125](cards/T-125-pr-45-face-presence.md) | #45: face presence is measured on consented clips before any use | Yerdaulet | todo | T-122 | M |
| [T-126](cards/T-126-grade-suggestions.md) | A teacher can ask for rubric suggestions with quotes and decides alone | Yerdaulet | todo | T-081, T-127 | L |
| [T-127](cards/T-127-language-model-gateway.md) | Language models run behind one internal gateway and have a marked test set | Yerdaulet | todo | T-064, T-114, T-116 | L |
| [T-128](cards/T-128-paraphrase-and-translation-reuse.md) | Paraphrased and translated reuse is compared across encoders and verified in shadow mode | Yerdaulet | todo | T-114, T-118 | L |
| [T-129](cards/T-129-safe-exam-browser.md) | Safe Exam Browser can be required for one exam | Aitbek | todo | T-122 | M |

## Phase 6. Edge, visibility, security tests, load, operations

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-131](cards/T-131-stores-failover-restore.md) | Loss of one node loses no answer or grade | Aitbek | todo | T-046 | L |
| [T-132](cards/T-132-gitops-exam-freeze.md) | Git describes the cluster, and exams get capacity early and no changes | Aitbek | todo | T-045, T-049, T-131 | L |
| [T-133](cards/T-133-observability-and-audit.md) | One trace leads from a click to a signal | Yerdaulet | todo | T-030, T-049 | L |
| [T-134](cards/T-134-edge-and-campus-path.md) | Cloudflare protects public traffic, private files and grades keep a path in Kazakhstan | Aitbek | todo | T-045, T-047, T-132 | L |
| [T-135](cards/T-135-public-site-docs.md) | A public site explains Examory in three languages | Syrym | todo | T-072, T-099, T-102, T-134 | L |
| [T-136](cards/T-136-notary-and-witnesses.md) | A forged or removed grade is found outside the gradebook database | Aitbek | todo | T-043 | L |
| [T-137](cards/T-137-load-and-fault-tests.md) | Three thousand students start one exam from one address while parts fail | Yerdaulet | todo | T-080, T-086, T-092, T-095, T-132, T-133, T-147 | L |
| [T-138](cards/T-138-retention-and-requests.md) | Expired data disappears everywhere and a person can ask for the own data | Yerdaulet | todo | T-059, T-067, T-101, T-110, T-144 | L |
| [T-139](cards/T-139-pentest-web.md) | Syrym attacks the web, sessions, uploads and roles, serious findings are fixed | Syrym | todo | T-078, T-079, T-082, T-084, T-134 | L |
| [T-140](cards/T-140-pentest-internal-ai.md) | Yerdaulet attacks from inside: events, services, AI tools, files and code | Yerdaulet | todo | T-092, T-104, T-106, T-136, T-139, T-142, T-145 | L |
| [T-141](cards/T-141-acceptance-run.md) | A recorded acceptance run closes the diploma scope | Syrym | todo | T-019, T-112, T-117, T-124, T-125, T-126, T-128, T-129, T-137, T-138, T-140, T-143, T-146, T-148, T-154 | L |
| [T-142](cards/T-142-audit-export-and-alerts.md) | Unusual actions leave protected evidence and reach a person | Yerdaulet | todo | T-043, T-059, T-133 | L |
| [T-143](cards/T-143-direct-exam-host.md) | The campus can take an exam when Cloudflare is down | Aitbek | todo | T-086, T-134 | M |
| [T-144](cards/T-144-backups-and-restore.md) | Backups survive an attacker and a restore is proven every week | Aitbek | todo | T-131 | L |
| [T-145](cards/T-145-network-and-admission-policies.md) | The cluster allows only listed calls and signed images | Aitbek | todo | T-041, T-132 | L |
| [T-146](cards/T-146-search-and-ai-visibility.md) | Search engines and AI agents find and read the public pages | Syrym | todo | T-135 | M |
| [T-147](cards/T-147-exam-client-faults.md) | Random faults hit the exam client every night | Yerdaulet | todo | T-086 | M |
| [T-148](cards/T-148-pilot-and-usability.md) | Students and teachers try the product and serious problems are fixed | Syrym | todo | T-047, T-076, T-083, T-085, T-090, T-094, T-111, T-121, T-123, T-139 | L |

## Phase 7. End of the diploma and after

| Task | Title | Owner | Status | Depends on | Size |
|---|---|---|---|---|---|
| [T-150](cards/T-150-campus-map.md) | A student finds a room from a lesson on the campus map | Syrym | todo | T-075, T-080, T-141 | L |
| [T-151](cards/T-151-later-second-site-own-gpu.md) | Later: second site, own GPU cards and hardware keys | Aitbek | later | T-131, T-136 | L |
| [T-152](cards/T-152-later-ml-studies.md) | Later: tutor with sources, speech, OCR benchmark and further ML studies | Yerdaulet | later | T-126, T-128 | L |
| [T-153](cards/T-153-later-integrations-and-channels.md) | Later: LTI, exports, Git submissions, more task types and more channels | Syrym | later | T-099, T-103, T-141 | L |
