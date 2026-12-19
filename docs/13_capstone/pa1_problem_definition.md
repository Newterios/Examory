# Examory. Assignment 1 (PA1): Problem Definition and Related Work

Capstone Project (CP 2026), Astana IT University. Team, group SE-2424: Kaiyrbekuly Aitbek (team lead), Shadiyarbek Syrym, Akhanov Yerdaulet. Supervisor: Sakhipov A.A., PhD.

This file is the source text of the PA1 report submitted through Moodle. The repository state it describes is recorded in [prior_work_snapshot.md](prior_work_snapshot.md).

## Project, links and what existed before the course

Examory is our approved graduation project: *Development of an AI-Powered LMS Platform for Academic Integrity, Personalized Learning Analytics, and Anomaly Detection*. It is a learning management system for one university in which every learning action, such as a quiz answer, a submission or a login, is recorded as an event in Apache Kafka. Three AI modules read the events: one looks for reused text and code, one builds learning analytics, one looks for unusual behaviour in quizzes. They produce risk signals. A teacher confirms or dismisses each one, and no signal changes a grade.

|  |  |
|---|---|
| **Repository** | https://github.com/Newterios/Examory (public, MIT licence) |
| **Task board** | YouTrack, project LMS: https://examory.youtrack.cloud/agiles/204-1/current. The board opens without an account, read-only. On 19 December 2026 it holds 55 tasks: 27 done, 2 in progress, 26 queued; 16 of the queued tasks were added for this course (LMS-40 to LMS-55). YouTrack hides assignee names from visitors who are not signed in; the owners of the course tasks are in Table 9. |
| **Supervisor** | Sakhipov A.A., PhD, Assistant Professor, School of Software Engineering |
| **Working rules** | One task, one branch, one pull request into `main`. Commit messages start with the task ID (`LMS-38: …`, `E-04: …`). Another member reviews before merge; a task closes only with its pull request attached. |

### Prior-work snapshot

The project did not start with this course. Stage 1 of the diploma ran from 7 to 24 October 2026 and was submitted under the tag `pre-defense-1`; the supervisor has since approved the technical specification and the architecture (checkpoint M3). Everything in Table 1 was done before Week 1. We do not claim it as course work and list it so that old and new material can be told apart.

The snapshot can be checked in the repository. On 19 December 2026 `main` stands at commit `42d825a` (16 November 2026) and the tag `pre-defense-1` points to commit `deda8a8`. Before this report the newest commit on any branch or pull request was dated 23 November 2026, so these hashes are also the state of the project at the start of the course. By the course plan Weeks 1 and 2 belong to the project charter and the related-work analysis. Their output is this report; its source and the full snapshot, with the head of every open pull request, are the first commit of the course, in `docs/13_capstone` on branch `LMS-40-capstone-pa1`.

*Table 1. Work completed before the course*

| What | Where | State |
|---|---|---|
| Proposal; seven interviews with teachers and students; comparison of existing systems and of technologies; literature review with 29 sources | `docs/01_proposal`, `docs/07_analysis`, `docs/05_literature` | In `main`, tag `pre-defense-1` |
| Technical specification v1.1 (58 FR, 16 NFR, 12 acceptance criteria), architecture, event contract, UML, Figma mockups | `docs/02_requirements`, `docs/03_architecture`, `docs/04_uml` | In `main`; approved by the supervisor at M3 |
| Verification plan with research question and hypotheses H1–H3 | `docs/08_verification` | In `main` |
| Two ML baselines: MinHash/LSH for text reuse; Isolation Forest and quantile rules for quiz behaviour | `ml/integrity`, `ml/anomaly` | In `main`; evaluated on synthetic data only |
| Behaviour simulator in Go and the experiment that tested H1, with timing calibrated on the public EdNet data | `sim/`, `ml/ednet`, `ml/experiments` | In `main`; H1 not supported, rules adopted (14 Nov 2026) |
| Platform core for the MVP scenario: `auth`, `quizzes`, `grading`, a shared Go kit, the anomaly scoring service, gateway | Pull request #31, head `ac76cb6` (16 Nov 2026) | Written, under review, not merged |
| Stage-2 backlog and 24 task branches for ML modules and supporting services | Pull requests #35 (head `f7cfaf2`) and #36–#59 (heads dated 23 Nov 2026) | Written, under review, not merged |

Course work is everything added from Week 1 on. For the open pull requests that means the review fixes and the merge, not the code written in November. The rest is new: the web client (no branch contains one yet), deployment to a staging server, integration and end-to-end tests, the security checks and the measurements in Section 3. Table 9 gives the tasks with owners, deadlines and planned hours.

## 1. Problem definition and objectives

### 1.1 About the Week 1 charter

We did not submit the Week 1 Project Charter as a separate document, so there was no instructor feedback to apply. The charter content is in this report: problem, aim, objectives and stakeholders in this section; scope, MVP, success criteria and the task board in Section 3; status and responsibilities in the snapshot above and in Section 4. It was revised against the feedback we did have: five written points from our supervisor on 23 October 2026 and the M3 approval that followed. Three of those points changed the project. Milestone M4, which had been gated by all 51 `must` requirements, was redefined as one end-to-end scenario. Rust with ONNX Runtime and a second analytics runtime were dropped. And we were asked what the research contribution is, which led to hypotheses H1–H3 and to the experiment described in Section 2.5.

### 1.2 The problem

At Astana IT University quizzes, submissions and final exams run through Moodle. Moodle stores what a student submitted and keeps a log of every quiz attempt [2]. Nobody reads that log as data. When a teacher suspects copied work or a shared quiz answer, the check is done by hand.

We know this from seven interviews held on 23 October 2026 with three teachers (Computer Organization and Architecture, Computer Networks, Python Programming II) and four students of the university [15]. All three teachers compare suspicious works manually: screenshots of installation steps, router configurations in Packet Tracer, Django model structures, GitHub commit history. One such check takes them 5 to 20 minutes. The strongest sign they described is the same mistake in two works, for example identical configuration errors in two network labs, or the same typos in field names in two Django projects. Leaked quiz variants are found only indirectly, through identical wrong answers, very short completion times and sudden score jumps. The Python teacher said these are noticed by chance during manual review.

Tools that could help exist, but they do not fit. Similarity services return a percentage; AI-writing indicators return a number that neither teachers nor students trust. Two of the four students accept such checks only if a person makes the final decision and they can explain their work. The teachers want the matching fragments and the student's earlier results; the Computer Networks teacher said a red “High Risk” label tells a teacher nothing. Independent research supports this distrust. Liang et al. [11] tested seven GPT detectors and found a mean false-positive rate of 61.3 % on essays written by non-native English speakers. Finally, the commercial services process student work on vendor servers, while Kazakhstan's Law No. 94-V on personal data expects it to be stored in the country [14].

Seven people from one university, interviewed on one day, are not a representative sample. We treat the findings as indicative: they tell us what to build first, and they do not tell us how common the problem is. No administrator has been interviewed yet.

**Problem statement.** Teachers at AITU cannot see which quiz attempts and submissions deserve a closer look, or why. The data that would show it is already recorded and never analysed, and the tools available on the market give scores without evidence, from servers outside the university.

What is missing is evidence, and the manual work that stands in for it. If a simple query over quiz logs gave teachers the same evidence, the problem would be solved, and our own result for H1 (Section 2.5) suggests that simple rules may be most of the answer.

### 1.3 Stakeholders

*Table 2. Users and other stakeholders*

| Stakeholder | What they need from the project | Source |
|---|---|---|
| Students | Fair assessment; a person decides, and they can explain or show drafts; one view of their progress; to know before an exam what is monitored, who sees it and when it is deleted | Interviews I1, I3, I4, I5 [15] |
| Teachers | A short list of cases worth a look, each with its basis (matching fragments, answer timing, earlier results); one-click dismiss; no automatic grade change, label or message to the dean's office | Interviews I2, I6, I7 [15] |
| Academic administrators of the School | One integrity policy across courses, an audit trail of decisions, control of retention and consent | Proposal §2; not interviewed yet |
| University (data protection) | A lawful basis, local storage and an approved retention schedule before any real student data is used | Specification §6.1; Law No. 94-V [14] |
| Supervisor | A measurable research contribution and a scope three students can finish | Feedback of 23 Oct 2026 [15] |

### 1.4 Aim and objectives

**Aim of the diploma.** Design and implement an event-driven learning management platform in which learning activity is collected as a stream of events and used by three explainable AI modules (academic integrity, personalized analytics, anomaly detection) that produce risk signals and recommendations for human review, never automatic verdicts.

The diploma has eight objectives (proposal §4). Table 3 shows where each one stands and which part belongs to this course.

*Table 3. Diploma objectives and the share of this course*

| Objective | Before the course | In this course |
|---|---|---|
| O1. Architecture and a shared Kafka event contract | Done; approved at M3 | Contract changes only through reviewed pull requests |
| O2. Requirements with acceptance criteria, consent and human review | Done; approved at M3 | None |
| O3. LMS core services | Code for `auth`, `quizzes`, `grading` in review (#31) | Merge and deploy the services of the scenario; `assignments`, `files`, `notifications` stay for stage 3 |
| O4. Integrity module (text and code reuse, AI-text indicators) | Baselines on synthetic data; offline runs in review | Not in the course MVP |
| O5. Anomaly detection in quizzes | Rules adopted after H1; scorer in review | Serve the rules through the platform with per-question evidence; compare with the forest in shadow mode |
| O6. Personalized analytics | Specification and mockups | Not in the course MVP |
| O7. Consent-based exam sessions and Windows agent | Specification | Not in the course MVP (stage 3) |
| O8. Evaluation with teachers in a pilot course | Protocol and hypotheses | Pilot is stage 4 (April 2027); the course covers the offline and technical evaluation |

**Course objectives.** For the ten weeks of this course we set six objectives:

- CO1. Run one scenario end to end on a staging server: a student logs in and takes a quiz, the anomaly service scores the attempt, and the teacher sees the signal with its evidence and confirms or dismisses it.
- CO2. Merge the services of that scenario (`auth`, minimal `users` and `courses`, `quizzes`, `grading`, the anomaly service, the Nginx gateway) into `main`, with unit, contract and integration tests running in CI.
- CO3. Build the three web screens of the scenario in Next.js: login, quiz taking and risk review.
- CO4. Verify the security controls the scenario relies on: authentication, course-scoped authorization and the audit record of every review.
- CO5. Replay simulated quiz behaviour through the platform, check that it computes the same features as the offline experiment, and measure load and memory on the staging server.
- CO6. Compare the result with the baselines of Section 2.5 and report what was not reached.

**How the software addresses the problem.** Every answer in a quiz becomes a `quiz.answered` event that carries the time since the question was shown and whether the answer was changed. When the attempt is submitted, the anomaly service applies per-feature rules and publishes a `risk.behavior_anomaly` signal with a plain-language explanation and the timing of each question. `grading` stores the signal next to the attempt. The teacher opens it, sees why it was raised, and confirms or dismisses it with a reason; that decision is recorded as `risk.reviewed`, and the grade stays as it was. The step “noticed by chance during manual review” becomes a list the teacher can open, with the basis for each entry.

### 1.5 Constraints

- **Time.** Ten weeks and 150 hours per student, 450 hours in total (Table 9). The MVP demonstration (milestone M4, 31 January 2027) falls in the winter exam session.
- **Infrastructure.** The whole stack runs on one VPS with 4 vCPU and 8 GB of RAM.
- **Data.** No real student data until the university approves its use under Law No. 94-V. Until then we work with synthetic data, the public EdNet dataset and test accounts.
- **Team.** Three people working in Go, TypeScript and Python, with 26 open pull requests to review before new work can build on them.
- **Principle.** A signal never changes a grade, labels a student or notifies anyone but the teacher (FR-26). A sanction needs a separate action by an authorized person.

## 2. Literature and existing solutions

### 2.1 What we compared and why

We picked five sources: three products and two studies. AITU runs **Moodle**, so Moodle is the current process. **Turnitin** is the commercial service universities usually attach to an LMS for text integrity. **JPlag** is an open-source code similarity tool, and programming courses are our pilot context. **Wollack (1997)** is a study of answer-copying detection in multiple-choice tests, the closest published method to what our MVP does with quiz attempts. **Liang et al. (2023)** is an independent test of the AI-text detectors that products such as Turnitin ship; with it, at least one row of evidence about such detectors does not come from a vendor.

Two systems from our earlier comparison are left out. Canvas behaves much like Moodle on the criteria below, so it would add a row without adding information. Proctorio covers proctoring, which is outside the course MVP; its place went to a study on the function the MVP does implement.

Product claims come from the vendors' own documentation, checked on 22 October 2026. Where the documentation says nothing, the matrix says *unknown*.

### 2.2 Comparison criteria

We fixed the criteria before analysing the sources. Each one comes from an interview finding or a requirement, so that the comparison measures what our users asked for.

*Table 4. Comparison criteria*

| # | Criterion | Why it matters for Examory |
|---|---|---|
| K1 | Coverage: which of the functions we need it provides (LMS core, text reuse, code reuse, AI-text indicators, quiz behaviour, proctoring, analytics) | Shows what a university has to combine today |
| K2 | Evidence for the teacher: matched fragments or timing, or only a score | All three teachers asked for the basis of a signal (finding F7) |
| K3 | Who decides: can the tool change a grade or label a student by itself | Students and teachers reject automatic verdicts (F3); FR-26 |
| K4 | Use of interaction data: does it look at how the work was done (timing, answer changes, synchrony) or only at the result | Leaked variants show up in timing and in identical wrong answers (F4) |
| K5 | Where student data is processed: on university servers or in the vendor's cloud | Local storage expectation of Law No. 94-V |
| K6 | Known accuracy limits and who documented them | False positives harm students (risk R3) |

### 2.3 The five sources

#### S1. Moodle

An open-source LMS under the GPL, run on the university's own servers. It covers courses, assignments and quizzes in full and records detailed logs of quiz attempts [2]. Its analytics include a predictive model for students at risk of dropping out [3], Safe Exam Browser can lock down an exam [5], and text similarity is available only through third-party plugins such as Turnitin, Compilatio and Ouriginal [4]. We found no report in its documentation that analyses attempt logs for timing or synchrony, and no stream of events that another service could subscribe to. Moodle matters to us twice: it is the process we compare against, and its quiz exports are the most likely source of real anonymized data for the pilot.

#### S2. Turnitin

A commercial service that plugs into an LMS through LTI. Its similarity report is the best evidence format in this comparison: matched sources with the copied text highlighted [6]. Its AI-writing indicator is weaker: a percentage without the passage-level basis, and the vendor itself says it should not be the only basis for action [7]. All processing happens in the vendor's cloud. Whether code gets any treatment beyond plain text is not documented on the pages we checked. From Turnitin we take the format of evidence that teachers recognise; we do not try to match its corpus.

#### S3. JPlag

An open-source code plagiarism detector [8, 9]. It turns programs into token sequences and finds shared tiles with Greedy String Tiling, so renamed variables and reformatting do not hide a copy. The output shows aligned matching code, and the tool runs locally. It runs as a separate program: the teacher exports submissions and starts it by hand, and it has no view of how a solution was written. Token normalisation can also make two short, independently written solutions look alike, which is why a match is a reason to talk to the students and is no proof by itself. The Python teacher we interviewed checks code by reading commit history; JPlag's approach is the reference for our planned code baseline.

#### S4. Wollack (1997)

A psychometric study of answer copying on multiple-choice tests [10]. We could read only its abstract; the publisher's page was not open to us, so what follows is limited to it. According to the abstract, classical copying indices suffer from “biased estimates of the expected number of answer matches between a pair of examinees”. The paper proposes ω, a statistic based on item response theory (the title names the nominal response model), and compares it with the best classical index, g2. ω kept the Type I error rate at or below the nominal level, while g2 inflated it. The power of ω depended on test length and on the share of items copied: it was good when at least 20 % of the items were copied on an 80-item test and at least 30 % on a 40-item test.

Those figures are the limit for our setting. They describe tests of 40 and 80 items. We have not measured how long quizzes at AITU are, and for shorter quizzes the reported power does not carry over. As an IRT-based statistic ω also depends on a fitted item model, and it works on answers; timing is the subject of separate response-time models such as van der Linden's [12]. Our time-window and answer-agreement check is motivated by this work but is a heuristic and should not be read as Wollack's statistic.

#### S5. Liang et al. (2023)

A study in *Patterns* that ran seven GPT detectors on 91 TOEFL essays by non-native English writers and 88 essays by US eighth-graders [11]. The detectors marked a mean 61.3 % of the TOEFL essays as AI-generated, and the authors caution against using such detectors in evaluative or educational settings, above all for non-native English writers. The result describes those detectors in 2023, and current tools may behave differently. It still applies directly to us: AITU teaches in English in Kazakhstan, so many of its students are non-native English writers, the group that was misjudged most often.

### 2.4 Comparison matrix

*Table 5. Comparison matrix (criteria K1–K6 from Table 4; numbers in brackets refer to the reference list)*

| Source / solution | Findings on K1–K6 | Strengths, limitations / evidence | Relevance to Examory |
|---|---|---|---|
| S1 Moodle<br>docs.moodle.org [2–5] | K1 full LMS; similarity via plugins [4]; at-risk model [3]. K2 depends on the plugin. K3 depends on the plugin. K4 logs attempts [2]; no analysis of them documented. K5 self-hosted. K6 unknown for quiz behaviour. | + complete LMS, self-hosted, open logs [2].<br>− no documented analysis of timing or synchrony; no event stream. | Current process and baseline; likely source of real quiz logs. |
| S2 Turnitin<br>guides.turnitin.com [6]; turnitin.com [7] | K1 text reuse; AI-writing indicator. K2 highlighted matches for similarity [6]; percentage for AI writing [7]. K3 instructor decides; AI score not to be the sole basis [7]. K4 no. K5 vendor cloud. K6 limits of the AI indicator stated by the vendor [7]. | + strongest evidence format [6].<br>− AI score without basis [7]; code handling unknown; data leaves the university. | Model for how matches are shown; no competitor on corpus size. |
| S3 JPlag<br>doi.org/10.3217/jucs-008-11-1016 [8]; github.com/jplag/JPlag [9] | K1 code reuse only. K2 aligned matching code [8]. K3 tool output only. K4 no. K5 runs locally [9]. K6 normalisation can merge simple independent solutions [8]. | + clear evidence; open source; local.<br>− separate tool, manual export; LMS integration unknown. | Reference method for the code-reuse baseline. |
| S4 Wollack (1997)<br>doi.org/10.1177/01466216970214002 [10]; abstract only | K1 quiz behaviour: answer copying between examinees. K2 a test statistic for a pair of examinees. K3 method only, takes no action. K4 answers; timing is not mentioned in the abstract. K5 not applicable (a method). K6 Type I error at or below the nominal level; good power at ≥ 20 % of items copied (80 items) or ≥ 30 % (40 items) [10]. | + controlled error rate, where the classical index g2 inflated it.<br>− power reported for tests of 40 and 80 items; needs a fitted IRT model; absent from the LMS teachers use. | Motivates our answer-agreement check; shows what a rule-based check gives up. |
| S5 Liang et al. (2023)<br>doi.org/10.1016/j.patter.2023.100779 [11] | K1 AI-text detection (7 detectors). K2 score only. K3 authors advise against evaluative use. K4 no. K5 unknown per detector. K6 mean FPR 61.3 % on non-native essays. | + independent, reproducible test.<br>− detectors of 2023, English only, small samples. | A score must never act alone; AI-text indicators stay offline until evaluated on our users. |

**Synthesis.** Four limitations matter most for our users.

- In the products, nobody analyses how a quiz was taken. Moodle keeps the log and stops there [2]. Research has methods (S4, and response-time models [12]). But S4 reports good power only for tests of 40 items or more with 20 to 30 % of the items copied, it needs a fitted item model, and none of the tools we examined puts such a method in front of a teacher. We call this a practical limitation; we do not claim a gap in research.
- Evidence is uneven. Similarity tools (S2, S3) show the matching text. AI-writing scores (S2) are numbers without a basis, and the independent evidence in the set (S5) shows how badly such numbers can misfire on our kind of students.
- Student data leaves the university with the commercial service (S2), which conflicts with the local storage expectation of Law No. 94-V [14].
- Detection numbers from synthetic data cannot be trusted as they stand, and that includes our own. In our prior experiment the same rule detector found 61.9 % of cheating attempts when anomalies were injected into its features and 36.2 % when cheating was simulated as behaviour [15]. For this reason no success criterion in Section 3 promises a recall figure.

The course MVP takes the first limitation in its practical form. It brings simple, explainable timing and agreement checks into the LMS and shows the teacher the evidence behind each one. Two things we will not attempt: web-scale source retrieval, which is Turnitin's strength, and the breadth of a mature LMS such as Moodle.

### 2.5 Baseline

We use two baselines, one for the process and one for the method.

**Process baseline: a Moodle quiz with manual review by the teacher.** This is how AITU works today. We have no measured value for it. The 5 to 20 minutes the teachers reported refer to comparing submissions, and nobody has timed the review of quiz attempts at AITU. The real comparison is hypothesis H2: the same teachers review the same attempts once from raw attempt data and once with signals and evidence, at least two teachers and 20 cases each, and we expect the median time per case to fall by 30 %. That needs real teachers and belongs to the stage-4 pilot in April 2027.

Inside the course we can measure a weaker version on simulated attempts. A teacher without signals who opens attempts at random finds a cheating attempt at the prevalence rate, 5 % or 12 % in our simulated cohorts. A teacher who opens the signal list finds one at the precision of the list. The ratio of the two is the lift over random review. The comparison is fair because both sides see the same attempts and the labels come from the simulator, independently of the detector.

**Method baseline: two-sided quantile rules per feature.** For each feature (time per question, number of answer changes, attempt duration and similar) a rule flags an attempt that falls outside the range seen in training data. This is the simplest explainable detector, and any model we add later has to beat it. We expected to replace it. Hypothesis H1 said that Isolation Forest [13] with peer features would gain at least 15 percentage points of recall over the rules at a false-positive rate of 5 % or less. We tested it on simulated students whose cheating is generated as behaviour (20 replicates, timing calibrated on EdNet). The forest lost 4.5 points on peer copying and 1.2 points on proxy test-taking [15]. H1 was not supported, and the rules became the detector we deploy. The result has a condition. When 12 % of the training attempts are cheating and nobody removes them before fitting, the rules lose most of their recall. The pilot therefore has to check how clean the reference data of a real quiz is.

So the product and the baseline are the same detector, and we say so plainly. What is compared against the baseline during the course is the Isolation Forest running in shadow mode: it scores every attempt on the platform, its score is stored and never shown to the teacher (task LMS-49). The decision rule stays the one of H1. The forest replaces the rules only with a gain of 15 points or more; below 5 points the rules stay. The comparison is fair because both detectors receive the same features from the same pipeline, the threshold is frozen at a 5 % false-positive rate on validation cohorts before the test, and the simulated students are identical. We report recall per cheating type with 95 % bootstrap intervals.

A consequence for a project with “AI-Powered” in its title: the MVP ships with no trained model in the path that reaches the teacher. We think this is the correct reading of our own evidence. A model earns that place by beating the rules on the platform path, and the course is where that comparison is first run on the platform.

### 2.6 Architecture style and technology stack

We chose the style before the technologies, by the three decisions Richards and Ford put first when choosing a style [1, ch. 18]: monolith or distributed, where the data lives, and whether communication is synchronous or asynchronous. The input is the set of characteristics the system needs, identified from requirements and constraints as in [1, ch. 4–5].

**Monolith or distributed.** A modular monolith was the realistic alternative, and for three students on one 8 GB server it is the cheaper one: one deployment, local transactions, simple debugging. We still chose a distributed design, because parts of the system need different characteristics. The quiz path has to answer within 500 ms and stay available 99 % of a month (NFR-1, NFR-11). The AI modules change every week, may lag by seconds, and must be able to crash or be retrained without a student noticing. The team also writes in three languages, and the detectors are Python, so they cannot live inside a Go process. One process cannot give these parts different availability and release cycles.

**Where the data lives.** Each service owns its database and no service reads another's tables. Grades, reviews and the audit record need transactions and sit in PostgreSQL. The price is that a teacher's view of “attempt plus signal” is assembled from two owners, which is why `grading` keeps its own copy of each signal.

**Synchronous or asynchronous.** Asynchronous by default: services publish events to Kafka and the AI modules only consume them. A synchronous call is allowed where the user needs an answer at once, such as a submission receipt or an access check. The trade-off, in the sense of [1, ch. 2], is eventual consistency: a signal appears seconds after the attempt, and the screen has to show “pending” in between (FR-28).

What this costs us is operational weight, and we limited it in two ways. The course MVP runs five small Go services where the full design has ten, and they share one Go kit for the outbox, the consumer and authentication, so the distributed plumbing is written once. If the measurement on the server (task LMS-34) shows that the stack does not fit, the documented fallbacks are MongoDB into PostgreSQL and Kafka to NATS. The style stays.

Table 6 gives the technology behind each layer. Cost is not a separate driver: every component is open source, and the staging server is one we already have.

*Table 6. Technology choices and their trade-offs*

| Layer | Chosen | Alternatives | Why | Trade-off we accept |
|---|---|---|---|---|
| Core services | Go (Gin) | Node.js (NestJS), Python (FastAPI) | Low memory per service and a single static binary; the team lead built a ten-service Go LMS (EduLMS) before | More verbose code, fewer built-in features |
| Event bus | Apache Kafka, single KRaft node | RabbitMQ, NATS JetStream | Consumers re-read from any offset; per-key ordering; 365-day retention of quiz events | About 1 GB of RAM; NATS is the fallback if the server cannot hold it (risk R7) |
| Storage | PostgreSQL, MongoDB, Redis, MinIO | PostgreSQL only; MongoDB only | Transactions for grades and audit; flexible analytics aggregates; token store; files behind presigned URLs | Four systems to run; MongoDB is the first to fold into PostgreSQL JSONB |
| Service calls | REST at the Nginx gateway, gRPC inside | REST everywhere; events only | Receipts must be immediate; typed contracts between Go services | gRPC needs extra tooling to debug |
| ML serving | Python (FastAPI, scikit-learn, datasketch) | Rust with ONNX Runtime; Triton, TorchServe | The adopted detector is a set of rules; 20 events/s; MinHash is not an ONNX model | Revisit only if scoring exceeds 2 s at p95 or half of one vCPU (task LMS-34) |
| Web client | Next.js, TypeScript | React SPA (Vite), Vue/Nuxt | Server rendering for dashboards; JWT middleware; team experience | Heavier than a static SPA |
| Analytics | Node.js, MongoDB pipelines | Python with pandas | Shares TypeScript types with the client; one runtime per component | pandas only in offline notebooks |
| Delivery | Docker Compose, GitHub Actions | Kubernetes | One server; Kubernetes is outside the project scope | The server is a single point of failure; recovery planned through nightly off-site backups |

Two rows of this table looked different in October. The first design served models from a Rust service with ONNX Runtime and split analytics between Node.js and pandas. Our supervisor asked which measurement showed that Python was not fast enough at 20 events per second. We had none, so Rust moved behind a measured trigger and analytics became Node.js only. H1 later made the case stronger: the detector we adopted is a handful of comparisons per attempt. Production now has three runtimes (Go, Node.js, Python) instead of five.

## 3. Scope and success criteria

### 3.1 Scope

**MVP for this course.** The scenario of milestone M4, running on staging and demonstrated on 31 January 2027. A student logs in, opens a course and takes a quiz (`quiz.started`, `quiz.answered`, `quiz.submitted`). The anomaly service scores the attempt and publishes `risk.behavior_anomaly`, which `grading` stores. The teacher opens the attempt, sees the explanation and the evidence, and confirms or dismisses the signal; the decision is published as `risk.reviewed`.

*Table 7. In scope and out of scope*

| In scope (course) | Out of scope |
|---|---|
| Services `auth`, `users` and `courses` (minimal), `quizzes`, `grading`, the anomaly service, the Nginx gateway and Kafka, merged and deployed to staging | **Later stages of the diploma:** `assignments`, `files`, `notifications`; integrity module in the platform; AI-text indicators; personalized analytics and dashboards; exam sessions, webcam analysis and the Windows agent; the pilot with real teachers and students |
| Requirements of the scenario: FR-1, FR-2 (minimal admin), FR-4, FR-5, FR-11 to FR-15, FR-17, FR-19, FR-24 to FR-26, FR-28, FR-41, FR-42, FR-45; NFR-5 and NFR-12 | **Outside the diploma:** mobile apps; agents for macOS and Linux; legally binding misconduct decisions; deepfake detection; multi-tenant operation; Kubernetes |
| Web screens: login, quiz taking, risk review | Real AITU quiz logs, until the university approves their use |
| Unit, contract, integration and one end-to-end test; load test of the quiz path; negative access tests; OWASP ZAP baseline scan |  |
| Replay of simulated behaviour through the platform; resource measurement on the staging server |  |

### 3.2 Success criteria

All targets come from the technical specification (v1.1) and the verification plan. None has been measured on the platform yet; the load profile is 100 concurrent users, 20 accepted events per second and at least 10 000 stored events on the staging server.

*Table 8. Success criteria of the course MVP*

| # | Metric | Target | How it is verified |
|---|---|---|---|
| 1 | End-to-end scenario on staging | All steps complete for a scripted student and teacher | Scripted API scenario in CI; live demonstration at M4 |
| 2 | Acceptance tests AC-3 (quiz lifecycle) and AC-8 (anomaly signal and review) | Both pass | Run on a tagged version; result recorded in `docs/06_reports` |
| 3 | Explained signals (FR-42): share of published signals that carry an explanation and per-question evidence | 100 % | Every `risk.behavior_anomaly` event validated against its JSON Schema in CI; the review screen shows the features out of bounds |
| 4 | Response time of saving an answer (NFR-1) | ≤ 500 ms at p95 under the load profile | 15-minute load test with k6 on the staging server |
| 5 | Time until a signal is visible to the teacher (NFR-3) | ≤ 10 s at p95 | Timestamps from publication of `risk.behavior_anomaly` to its appearance in `grading` |
| 6 | Cost of scoring one attempt (trigger of decision D5) | ≤ 2 s at p95 and ≤ 50 % of one vCPU at 20 events/s with the full stack | Measurement task LMS-34 |
| 7 | Access control (NFR-5) | 100 % of negative tests refused: another student, another course, wrong role | Tests in CI; one accepted request fails the build |
| 8 | Delivery under failure (NFR-12) | 0 lost answers, 0 duplicate signals, exactly one `quiz.submitted` per attempt | Integration test with Kafka paused and events delivered twice |
| 9 | No automatic sanction (FR-26) | 0 grades changed by a signal or a review | Test compares the grade before and after a review |
| 10 | Replay parity | Identical feature vectors for every replayed attempt, platform against offline | Replay script (task LMS-55); number of mismatches reported |
| 11 | Process baseline: lift of the signal list over random review (precision divided by prevalence) | Greater than 1 at the lower bound of the 95 % interval, at prevalence 5 % and 12 % | Replayed simulated cohorts with simulator labels; bootstrap interval |
| 12 | Method baseline: recall of the shadow forest minus recall of the rules, per cheating type, at FPR ≤ 5 % | Reported with 95 % intervals; H1 rule applied (≥ 15 points to replace the rules) | H1 protocol re-run on attempts replayed through the platform |
| 13 | Security scan of the gateway | 0 high-risk alerts | OWASP ZAP baseline scan |

Two hypotheses are measured outside the course. H2 (review time with evidence) needs the pilot in stage 4. H3 (MinHash with LSH on the PAN-PC-11 corpus, pair precision ≥ 0.90 and recall ≥ 0.85 on reuse of 50 tokens or more) belongs to the integrity module, which is not in the course MVP. We do not report results for either until they are measured.

### 3.3 Task board and planned effort

Table 9 is the task board of the course: each task with its owner, priority, deadline and planned hours. The hours are estimates made at the start of the course and add up to 150 per member. Most service code already exists in review, so the hours go to review, rework, integration, the web client, tests and measurement, and little of it to first drafts. The scope is achievable on that condition. If the review of #31 uncovers a redesign, the first thing to move out is the load measurement of LMS-55, and the scenario itself stays.

Every row is a task on the YouTrack board, with the same owner, priority and deadline there. LMS-40 to LMS-55 were added on 19 December 2026 for this course. An E-number in brackets is the card of the stage-2 backlog (pull request #35) the task comes from, followed by its pull request. Two board tasks of stage 2, LMS-15 and LMS-16 (analytics skeleton and dashboard prototypes), stay on the board and are outside the course MVP.

*Table 9. Tasks of the course: owner, priority, deadline, planned hours*

| ID | Task | Owner | Priority | Deadline | Hours |
|---|---|---|---|---|---|
| LMS-38, LMS-12, LMS-14 | Review fixes and merge of the platform core (#31): `auth`, `quizzes`, `grading`, gateway | Aitbek | Critical | 27 Dec 2026 | 30 |
| LMS-41 | Review of the stage-2 pull requests the scenario needs (#39–#43, #50, #56) | Aitbek | Major | 10 Jan 2027 | 20 |
| LMS-42 | Staging deployment on the VPS: Compose stack, Nginx, TLS | Aitbek | Critical | 10 Jan 2027 | 20 |
| LMS-34 | Memory and CPU of the full stack on the VPS | Aitbek | Major | 15 Jan 2027 | 10 |
| LMS-43 | End-to-end test in CI; AC-3 and AC-8 run on a tagged version | Aitbek | Critical | 24 Jan 2027 | 25 |
| LMS-44 | Load test (k6), negative access tests, OWASP ZAP scan | Aitbek | Major | 28 Jan 2027 | 25 |
| LMS-45 | Web client: project setup, login, token refresh | Syrym | Critical | 3 Jan 2027 | 30 |
| LMS-46 | Web client: quiz-taking screen (timer, answer saving) | Syrym | Critical | 17 Jan 2027 | 45 |
| LMS-47 | Web client: risk review screen (explanation, evidence, confirm or dismiss) | Syrym | Critical | 24 Jan 2027 | 40 |
| LMS-48 | UI states and accessibility checks of the three screens (NFR-14, NFR-15) | Syrym | Normal | 28 Jan 2027 | 15 |
| LMS-49 (E-04, #39) | Anomaly service publishes the rules; forest in shadow mode | Yerdaulet | Critical | 3 Jan 2027 | 20 |
| LMS-50 (E-08, #43) | Minimal `courses` service | Yerdaulet | Critical | 3 Jan 2027 | 20 |
| LMS-51 (E-09, #56) | Grade entry in `grading` (FR-17) | Yerdaulet | Critical | 10 Jan 2027 | 15 |
| LMS-52 (E-10, #50) | Course-scoped teacher access (NFR-5) | Yerdaulet | Major | 10 Jan 2027 | 10 |
| LMS-53 (E-07, #42) | Per-question timing evidence (FR-42) | Yerdaulet | Major | 10 Jan 2027 | 15 |
| LMS-54 (E-05, #40) | Scorer metrics and processing states (FR-28) | Yerdaulet | Normal | 17 Jan 2027 | 15 |
| LMS-55 (E-06, #41) | Replay through the platform: feature parity and load | Yerdaulet | Major | 24 Jan 2027 | 35 |
| LMS-38 | M4 demonstration of the scenario on staging | All | Critical | 31 Jan 2027 | in the tasks above |
| LMS-40 | Course reports PA1–PA4, evaluation against the baselines, midterm and endterm reviews | All | Major | Per Moodle | 20 each |
|  | **Total** |  |  |  | **450** (150 per member) |

## 4. Team and contribution

All three of us are in group SE-2424. Table 10 states what each member contributed before the course, with the pull requests that show it, what each did in Weeks 1 and 2, and which parts each presents at the defence. Any member can be asked about any other part.

*Table 10. Contribution statements and responsibilities*

| Member | Contribution before the course (evidence) | Weeks 1–2 of the course | Course responsibility; presents at the defence |
|---|---|---|---|
| Kaiyrbekuly Aitbek, team lead | Proposal, architecture, event contract, system and technology comparisons, verification plan, project management (PRs #10, #11, #13–#19, #22, #24–#26). Behaviour simulator and the H1 experiment (#34). Platform core `auth`, `quizzes`, `grading` (#31, in review). Four of the seven interviews. | Confirmed the syllabus in the LMS; enrolled in AI-SANA Program 2. Led the preparation of this report and recorded the prior-work snapshot from the repository. Opened read-only access to the task board and added the course tasks LMS-40 to LMS-55. First course commit: report source and snapshot (LMS-40). | Review and merge of all pull requests; gateway; staging; CI, end-to-end, load and security tests. Presents: snapshot, problem and objectives (1.2, 1.4, 1.5), style and stack (2.6), scope (3.1). |
| Shadiyarbek Syrym | Technical specification, user stories, glossary, UML diagrams, dashboard specification, Figma mockups (PRs #1, #2, #3, #12, #20, #23). Two of the seven interviews. | Confirmed the syllabus in the LMS; enrolled in AI-SANA Program 2. Read this report and agreed the MVP scope, the deadlines and the web client tasks LMS-45 to LMS-48. | Web client in Next.js: login, quiz taking, risk review; how evidence is shown. Presents: stakeholders and interviews (1.3), sources S1 and S2, success criteria 1–5. |
| Akhanov Yerdaulet | Literature reviews and publication table, datasets and evaluation protocol, synthetic generator, two ML baselines with tests (PRs #4–#9, #21). One interview. Stage-2 branches for the anomaly service, `courses`, grade entry and offline evaluation (#36–#59, in review). | Confirmed the syllabus in the LMS; enrolled in AI-SANA Program 2. Read this report and agreed the MVP scope, the deadlines and the tasks LMS-49 to LMS-55. | Anomaly service with rules and shadow forest, evidence, metrics, replay; rework of `courses` and grade entry. Presents: criteria (2.2), sources S3–S5, baseline (2.5), success criteria 6–13. |

## References

1. Richards M., Ford N. *Fundamentals of Software Architecture: An Engineering Approach*. 1st ed. O'Reilly, 2020. Chapters 2, 4, 5, 18.
2. Moodle documentation. Logs. https://docs.moodle.org/en/Logs
3. Moodle documentation. Analytics. https://docs.moodle.org/en/Analytics
4. Moodle documentation. Plagiarism prevention. https://docs.moodle.org/en/Plagiarism_prevention
5. Moodle documentation. Safe Exam Browser. https://docs.moodle.org/en/Safe_Exam_Browser
6. Turnitin. Understanding the similarity score. https://guides.turnitin.com/hc/en-us/articles/23435833938701-Understanding-the-similarity-score
7. Turnitin. AI writing. https://www.turnitin.com/solutions/topics/ai-writing/
8. Prechelt L., Malpohl G., Philippsen M. Finding plagiarisms among a set of programs with JPlag. *Journal of Universal Computer Science*, 8(11), 1016–1038, 2002. https://doi.org/10.3217/jucs-008-11-1016
9. JPlag. Source code repository. https://github.com/jplag/JPlag
10. Wollack J.A. A nominal response model approach for detecting answer copying. *Applied Psychological Measurement*, 21(4), 307–320, 1997. https://doi.org/10.1177/01466216970214002
11. Liang W., Yuksekgonul M., Mao Y., Wu E., Zou J. GPT detectors are biased against non-native English writers. *Patterns*, 4(7), 100779, 2023. https://doi.org/10.1016/j.patter.2023.100779
12. van der Linden W.J. A lognormal model for response times on test items. *Journal of Educational and Behavioral Statistics*, 31(2), 181–204, 2006. https://doi.org/10.3102/10769986031002181
13. Liu F.T., Ting K.M., Zhou Z.-H. Isolation Forest. *IEEE International Conference on Data Mining*, 413–422, 2008. https://doi.org/10.1109/ICDM.2008.17
14. Republic of Kazakhstan. Law No. 94-V “On Personal Data and their Protection”, 2013. https://old.adilet.zan.kz/rus/docs/Z1300000094
15. Examory repository, https://github.com/Newterios/Examory, commit `42d825a`: `docs/01_proposal/proposal.md`; `docs/07_analysis/user_research.md` (interviews I1–I7, findings F1–F9), `existing_systems.md`, `technology_comparison.md`; `docs/02_requirements/technical_specification.md`; `docs/08_verification/verification_plan.md`; `docs/09_project_management/project_management.md`; `docs/10_supervisor_feedback.md`; `docs/06_reports/article-experiment-2026-11.md` (H1 experiment).
