# Prior-work snapshot for the Capstone Project course (CP 2026)

Recorded on 19 December 2026 (course Week 2). The course assesses only work completed during the course, so this file fixes what existed before it. Everything listed here was written before Week 1 and is not claimed as course work.

## State of `main`

| Ref | Commit | Date |
|---|---|---|
| `main` | `42d825a8a40bd68a34001ba12e91278de9586f65` | 16 Nov 2026 (merge of pull request #34) |
| tag `pre-defense-1` | `deda8a8` | 23 Oct 2026 |

No commit was made on `main` between 16 November 2026 and the date of this snapshot. The newest commit on any branch or pull request before the snapshot is dated 23 November 2026, so the hashes below are also the state of the project at the start of the course.

## Open pull requests (written before the course, under review, not merged)

| PR | Branch | Head | Head date | Author | Commits ahead of `main` | Title |
|---|---|---|---|---|---|---|
| #31 | `LMS-38-m4-quiz-core` | `ac76cb6` | 2026-11-16 | Kaiyrbekuly Aitbek | 12 | LMS-38: M4 quiz core: auth, quizzes, grading and anomaly scoring services |
| #35 | `LMS-38-stage2-backlog` | `f7cfaf2` | 2026-11-22 | Kaiyrbekuly Aitbek | 1 | LMS-38: stage 2 backlog for ML modules and supporting services |
| #36 | `E-01-pan-evaluation` | `c4c4a02` | 2026-11-23 | Akhanov Yerdaulet | 1 | E-01: measure MinHash on PAN-PC-11 |
| #37 | `E-02-thesis-ml` | `ab35213` | 2026-11-23 | Akhanov Yerdaulet | 1 | E-02: draft the ML literature and methods sections |
| #38 | `E-03-code-similarity` | `97128dc` | 2026-11-23 | Akhanov Yerdaulet | 1 | E-03: evaluate token winnowing on Java code |
| #39 | `E-04-rules-scorer` | `4df6070` | 2026-11-23 | Akhanov Yerdaulet | 13 | E-04: compare quantile rules and the shadow Isolation Forest |
| #40 | `E-05-scorer-metrics` | `cc369a6` | 2026-11-23 | Akhanov Yerdaulet | 13 | E-05: expose scorer metrics and processing status |
| #41 | `E-06-simulator-replay` | `de23708` | 2026-11-23 | Akhanov Yerdaulet | 15 | E-06: verify replay parity and measure end-to-end load |
| #42 | `E-07-question-evidence` | `87d4489` | 2026-11-23 | Akhanov Yerdaulet | 14 | E-07: include per-question timing evidence in behavior risks |
| #43 | `E-08-courses` | `29b9dbf` | 2026-11-23 | Akhanov Yerdaulet | 15 | E-08: add course content and enrollment access |
| #44 | `E-18-ai-text` | `23ece25` | 2026-11-23 | Akhanov Yerdaulet | 1 | E-18: measure English AI-text indicators offline |
| #45 | `E-19-face-presence` | `bc8e58d` | 2026-11-23 | Akhanov Yerdaulet | 2 | E-19: detect face-presence intervals in authorized recordings |
| #46 | `E-20-moodle` | `6710784` | 2026-11-23 | Akhanov Yerdaulet | 1 | E-20: convert pseudonymized Moodle attempt and response exports |
| #47 | `E-16-group-fpr` | `2ffbae1` | 2026-11-23 | Akhanov Yerdaulet | 2 | E-16: evaluate false positives by student behavior |
| #48 | `E-11-text-integrity` | `c432421` | 2026-11-23 | Akhanov Yerdaulet | 19 | E-11: index submissions and publish verified text overlap |
| #49 | `E-13-client-events` | `6c1cb24` | 2026-11-23 | Akhanov Yerdaulet | 20 | E-13: collect bounded client events for owned open attempts |
| #50 | `E-10-course-access` | `09c6411` | 2026-11-23 | Akhanov Yerdaulet | 19 | E-10: enforce course membership in quizzes and grading |
| #51 | `E-17-gain-rule` | `9993e9e` | 2026-11-23 | Akhanov Yerdaulet | 3 | E-17: evaluate score gains against prior quiz attempts |
| #52 | `E-14-live-input-v2` | `4a3a3e5` | 2026-11-23 | Akhanov Yerdaulet | 16 | E-14: support partial and weighted quiz attempts |
| #53 | `E-15-quiz-reference` | `1050e4f` | 2026-11-23 | Akhanov Yerdaulet | 19 | E-15: fit versioned quiz references from earlier submissions |
| #54 | `E-22-notifications` | `558dbae` | 2026-11-23 | Akhanov Yerdaulet | 22 | E-22: add private student notifications for deadlines and assessment outcomes |
| #55 | `E-23-model-cards` | `da03983` | 2026-11-23 | Akhanov Yerdaulet | 2 | E-23: document evidence and limitations for four detectors |
| #56 | `E-09-teacher-grades` | `25de6ec` | 2026-11-23 | Akhanov Yerdaulet | 21 | E-09: publish and correct teacher-assigned grades |
| #57 | `E-12-submission-risk-review` | `e195452` | 2026-11-23 | Akhanov Yerdaulet | 23 | E-12: review plagiarism signals for submissions |
| #58 | `E-21-file-uploads` | `b01cad7` | 2026-11-23 | Akhanov Yerdaulet | 22 | E-21: upload immutable student files through MinIO |
| #59 | `E-21-assignment-submissions` | `7a64416` | 2026-11-23 | Akhanov Yerdaulet | 24 | E-21: publish assignments and issue submission receipts |

For these pull requests the course work is the review fixes and the merge made from Week 1 on. The code at the heads listed above is prior work.

## What is new in the course

The web client (no branch contains one at the snapshot), deployment to a staging server, integration and end-to-end tests, security checks and measurements. The tasks, owners, deadlines and planned hours are in Table 9 of [pa1_problem_definition.md](pa1_problem_definition.md) and on the YouTrack board of project LMS (tasks LMS-40 to LMS-55).

## How to check

```bash
git rev-parse origin/main            # 42d825a... at the snapshot
git rev-parse pre-defense-1^{commit}  # deda8a8...
git fetch origin "+refs/pull/*/head:refs/remotes/pr/*"
git log -1 --format="%h %cs" pr/31   # ac76cb6 2026-11-16
```
