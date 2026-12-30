# ADR-019: Calibrated ML

Read this when you add a detector, change a threshold, publish a signal or send data to a GPU service.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: partly offline. The calibration study of 22 December 2026 is on a branch without a pull request. The live scorer in open pull request #31 is not calibrated; #39 replaces its model with rules and is a draft.

## Context

Most students are honest, so false alarms decide whether teachers trust the system. On 20 simulated quizzes with 12 % cheating attempts (branch `LMS-49-rule-calibration-poc`, `RESULTS.md`, 120 reference students):

| Rule | False-positive rate | Recall |
|---|---|---|
| Rules as in #39 | 25.9 % [24.4, 27.7] | 54.5 % |
| Adopted variant C3 | 2.5 % [1.6, 3.4] | 13.4 % [8.8, 18.0] |

C3 publishes nothing until a quiz has 240 reference students. All numbers are simulated.

## Decision

- A detector of behaviour states its false-positive rate and the size of its reference, holds the rate on a quiz it has not seen, or answers "not enough data".
- The threshold comes from an order statistic with a target fixed in advance. For 5 % at 95 % confidence this needs at least 59 clean calibration attempts.
- Results are reported per left-out quiz, because attempts of one quiz are not independent.
- Text and code similarity have another rule: a minimum length of evidence, removal of templates, and a measured number of false pairs per class.
- A signal belongs to one attempt or submission. No score of a person is stored.
- Detectors never read or write grades. A failed or silent detector never blocks a student.
- Training on Modal uses only public or synthetic data. Real student data is processed only on own hardware in Kazakhstan.
- A new model runs in shadow mode first. A named person promotes it.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Fixed threshold on a score | Gave the 25.9 % above |
| Classifier trained on injected anomalies | The team's own paper measured a large loss on cheating simulated as behaviour |
| AI-text detector as a signal | In #44 one detector flagged 41 of 91 essays written by people. It stays off |
| Large language model as a judge of behaviour | Slow and not calibrated |
| Pseudonymised student data on Modal | Still personal data while a key exists |

## Consequences

- Most small quizzes get "not enough data". This is a correct answer, and the interface must show it well.
- Low false alarms cost recall. Many cheating attempts stay unseen.
- A rate per attempt adds up: an honest student with 40 quizzes at 5 % has an 87 % chance of at least one false mark, if errors are independent. High-stakes exams need a lower rate.
- A guarantee for each single quiz needs dozens of earlier quizzes. Until then the text says "measured rate".
- The own GPU hardware is not in use yet. Until it is, real data is scored on processors.

## When to revisit

After the first real quizzes with consent, or when a method keeps the rate with fewer reference students.

Related: [plan.md](../../ml/plan.md), [results-today.md](../../ml/results-today.md), [serving.md](../../ml/serving.md), [modal.md](../../ml/modal.md).
