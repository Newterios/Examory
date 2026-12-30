# Assignments, questions and rubrics

Read this when you add an assignment or question type, build the submission or grading screens, or need to know how points, attempts and lateness are calculated.

## State on 28 December 2026

| Part | State |
|---|---|
| Publish an assignment for one group (text, code or file), submit 1 to 4 uploaded files, receipt with server time, attempt number, late mark and SHA-256 | in open pull request #59; no draft, no edit, no screen, and the teacher cannot open the submitted text yet |
| Upload of UTF-8 text files up to 2 MiB | in open pull request #58, storage changed in #71 |
| Quiz with choice questions, timed attempts, automatic score | in open pull request #31, screen in #64 |
| Teacher grade with revisions | in open pull request #56, quiz attempts only, one criterion called `total` |
| Rubric, defence points, late policy, other question types | planned, phases 2 and 3 |

## One assignment, four parts

Every graded thing has the same four parts. A new kind therefore gets deadlines, excuses, defence sign-up and all channels without extra code.

| Part | Holds | Page |
|---|---|---|
| Content | text, files, questions or a coding problem | this page |
| Rules | open, due, cutoff, attempts, accepted files, differences between groups | [academic-model.md](academic-model.md) |
| Assessment | rubric version, points, late policy | this page |
| Defence | `none`, `optional` or `required`, points, lessons where it can happen | [defence-queue.md](defence-queue.md) |

The student sees all four parts before starting: the criteria with points, the points for the defence, the deadline that applies to them and why, attempts left, and the lateness rule.

## Assignment kinds

The team lead accepted the list of kinds and question types on 30 December 2026 together with the [decision records](../architecture/decisions/README.md). The phase is the phase of the [board](../../tasks/BOARD.md) in which a teacher and a student can first use the kind completely. The other two members review the list in the pull request of T-003. FR-105 asks for the same rules for deadlines, criteria, defence and excuse in every kind.

| Kind | The student hands in | Score comes from | Requirement | Phase and card | State |
|---|---|---|---|---|---|
| `text` | an essay written in the page or uploaded | rubric | FR-7, FR-9, FR-105 | 3, T-078 | upload in #59; editor planned |
| `file` | PDF, DOCX, archive and other allowed types | rubric beside the page, notes on the PDF | FR-7 to FR-9, FR-105 | 3, T-078 | text files in #59; the rest planned, see [files.md](../architecture/files.md) |
| `code` | source files | rubric; test results as a suggestion | FR-105, FR-209, FR-221 | 3, T-078 and T-091 | upload in #59; tests planned |
| `live_code` | code or SQL written in the browser | hidden tests give a suggested score for one criterion | FR-195 to FR-225 | 3, T-091 to T-093 | planned, see [live-coding.md](live-coding.md) |
| `quiz` | answers in a timed attempt | automatic score, released by the teacher | FR-11 to FR-15, FR-253 to FR-281 | 0 with choice questions, T-010; 3 complete, T-087 and T-088 | in #31 without release; see [exams.md](exams.md) |
| `uml` | a diagram drawn in the page | rubric | FR-125 | 3, T-085 | planned |
| `project` | parts with separate deadlines, usually by a team | rubric per part | FR-420, FR-124 | 3, T-053 and T-078 | planned |
| `offline` | nothing; oral answer, presentation or work on paper | rubric filled in by the teacher | FR-114 | 3, T-053, T-064 and T-082 | planned |
| Git repository, external LTI tool | a fixed commit, a result of a tool | rubric | FR-105, could | 7, T-153 | planned, after the diploma |
| Notebook, scanned paper, peer review as feedback without points | | | FR-105 for the notebook, FR-277 for scans, none for peer review | no card | idea, after the diploma |

No kind changes a grade by itself. A quiz score, a test result and a risk signal reach the teacher as information, and the teacher publishes the grade (FR-26, FR-221, FR-290).

Team work is a setting of any kind except `quiz`. A team hands in once and shares the points for the work. Each member defends alone and gets separate defence points. If one member has an excuse, the others keep their deadline and place, and that member gets another defence date.

## Question types

A type is one package with a JSON Schema, a scorer, a view, an editor and a filter that removes the answer key. Published question versions never change.

| Type | Scoring | Requirement | Phase and card | State |
|---|---|---|---|---|
| Single choice, multiple choice (true or false is a choice with two options) | full points only for the exact set; partial credit planned | FR-11, FR-253, FR-255 | 0 in #31, partial credit 3, T-087 | in #31, 2 to 8 options |
| Number with tolerance and unit; short text with named match rules | automatic | FR-253 | 3, T-087, T-088 | planned |
| Matching, ordering, gaps, table | automatic, partial credit; usable by keyboard | FR-253, FR-255 | 3, T-087, T-088 | planned |
| Parsons problem: put code blocks in order, with false blocks | automatic | FR-253 | 3, T-085 | planned |
| Code tracing: predict the output or a value | automatic | FR-253 | 3, T-085 | planned |
| Code question inside a quiz | hidden tests, see [live-coding.md](live-coding.md) | FR-253, FR-207 | no card, see [ideas.md](ideas.md) | planned; a code task is its own kind `live_code` |
| Free answer, "explain this code", file answer | rubric, by the teacher; the result stays "partly checked" until all points are saved | FR-253, FR-256 | 3, T-154 | planned |
| Question with parameters | variants are generated and frozen before publication | FR-259 | no card, see [ideas.md](ideas.md) | planned |
| Place on a picture, diagram, formula, audio answer | picture and formula automatic, diagram and audio by the teacher | FR-253 | no card, see [ideas.md](ideas.md) | planned |

The anomaly scorer was measured only on choice questions. For every other type it reports "not assessed" until its error rate is measured on that type, see [serving.md](../ml/serving.md).

## Life cycle

```mermaid
stateDiagram-v2
  [*] --> draft
  draft --> submitted: student hands in
  submitted --> under_review: teacher opens
  under_review --> returned: needs changes
  returned --> draft: next attempt
  under_review --> graded: teacher publishes
```

The diagram shows a submission. The assignment itself is `draft`, `published` or `archived`; open and closed follow from the clock.

- Handing in is one confirmed action. The time the server receives it decides lateness; upload time is shown separately. In #59 the time is taken after the files are read, which can make a punctual work late; this is a known defect.
- An uploaded file that was not handed in is a draft. The student is warned before the deadline.
- The last handed-in attempt counts, unless the assignment says `best`. When a defence starts, the attempt being defended is fixed and a later upload is refused.
- After the cutoff nothing can be handed in. Without a cutoff, late work is accepted until the run ends.
- Attempts are counted by the server. A technical failure of the platform does not use one up.
- When a published assignment changes, students with a draft see what changed. Edits that can change a result follow the approval rules in [agents-and-bots.md](agents-and-bots.md).

## Rubric

A rubric version belongs to one assignment. Each criterion has a key, a title, a maximum, optional levels with descriptions, and a stage:

- `work`: judged from what was handed in;
- `defence`: judged when the student explains the work.

Rules:

1. Criteria of a stage add up to the points of that stage. Work and defence together give the maximum. With `none` the defence has zero points.
2. With `optional` the teacher chooses what happens without a defence, and students see it in advance: `bonus` (defence points come on top, up to the maximum) or `scaled` (the work points are scaled to the full maximum).
3. The version is frozen when the first defence starts or the first grade is published. An edit after that makes a new version; a published grade keeps the version it used.
4. A test result, a quiz score or an ML suggestion only fills in a proposed value. The teacher publishes it.
5. The queue reports that a defence took place, never points. Points are entered in `gradebook` through the web client.

A missing part is shown as missing and never as zero. If a required defence did not take place, the total stays open until the teacher records "not defended" with a confirmation or the student defends later.

## Late policy

| Field | Meaning | Example |
|---|---|---|
| `per_day` | share of the earned work points lost for each started 24 hours | 10 % |
| `max` | largest total loss | 50 % |
| `cutoff` | last moment for handing in | 7 days after due |

The values are examples; the university or the course sets them. The loss applies to the stage `work` only. Raw points and the late loss are stored separately, so a later order can bring a new proposal without touching the marks. Lateness is calculated from the student's own current deadline. It is final when the grade is published.

## Example of points

Lab 3 has 100 points: 60 for the work, 40 for the defence. All numbers are invented. The student hands in 27 hours late, which is two started days.

| Stage | Criterion | Maximum | Given |
|---|---|---|---|
| work | program gives correct results | 30 | 27 |
| work | tests | 15 | 12 |
| work | short report | 15 | 11 |
| defence | explains own code | 25 | 22 |
| defence | makes a small change on request | 15 | 10 |

Work: 27 + 12 + 11 = 50. Late loss: 2 x 10 % of 50 = 10, so 40 remain. Defence: 22 + 10 = 32. Total: 40 + 32 = 72 of 100. If an order later covers the late days, the loss becomes 0 and the teacher gets a proposal for 82. If the grade was already published, the correction needs a reason and a second person, see [grade-ledger.md](../security/grade-ledger.md).

## What to test

Sums of points and the late loss with property tests; hand-in at the exact deadline and with a slow file service; two hand-ins at once with one attempt left; no answer key in any student response, per question type; a new rubric version does not change an old grade.
