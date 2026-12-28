# T-126 A teacher can ask for rubric suggestions with quotes and decides alone

Owner: Yerdaulet. Phase: 5. Depends on: T-081, T-127. Size: L. YouTrack: LMS-176.

## Goal

A teacher asks for a suggestion, sees points per criterion with an exact quote from the work, and accepts, edits or rejects each one. A suggestion alone changes nothing, and the feature stays off if its tests fail. Requirements: FR-374 to FR-376.

## Read

- `documentation/ml/serving.md`, section on the grading assistant
- `documentation/ml/plan.md`, line L6 and hypothesis H7
- `docs/02_requirements/technical_specification.md`: FR-37, FR-38
- `docs/03_architecture/events.md`: `analytics.grade_suggestion`
- `documentation/security/grade-ledger.md`
- `documentation/security/invariants.md`: INV-01, INV-02, INV-32, INV-33

## Do

1. Add the task `grade_suggestion` to the gateway of T-127 with a fixed output schema: criterion id, points or null, quote start and end, reason, abstained. Input: rubric snapshot with version, the extracted text as a data field, no name and no earlier grade.
2. Check each item on the server. The quote must exist at that place in the text, the points must lie in the range and step of the criterion, and the rubric version must be the present one. A failed item becomes "cannot judge", it is never repaired.
3. Abstain when repeated samples disagree, when the text layer is poor or missing, or when the criterion needs something a text cannot show, for example the defence.
4. Store suggestions in the assistant's own database: `grade_proposal` (submission, rubric version, model version, prompt version, items, state proposed, accepted, edited, rejected or expired). A new submission or rubric version expires it.
5. Routes: `POST /v1/assignments/{id}/grade-proposals` starts a batch for a teacher of the course, `GET /v1/submissions/{id}/grade-proposal` returns one, `POST /v1/submissions/{id}/grade-proposal/decision` stores accept, edit or reject for one criterion. A student gets 404.
6. Publish `analytics.grade_suggestion` with rubric id and version, criterion points, total and model version. No quote and no student text in the event. `gradebook` does not read `ai.analytics`.
7. In the grading screen of T-081 show quote, points and reason beside the criterion. An accepted value fills the teacher's own draft. Saving and publishing go through the normal signed step of `gradebook` with the teacher as actor.
8. Refuse the decision route for every client except the web with a fresh session. MCP may say how many suggestions wait and give a link, without points, quotes or text.
9. Hide suggestions for a random 20 % of works until the teacher has saved own points. Choose the works on the server, store the choice, and report the difference between blind and assisted marks.
10. Compare models by prompt first: Qwen4-35B-A3B, Qwen3.8-27B and a Kazakh fine-tune, on SciEntsBank and Beetle (CC BY 4.0). Then train one LoRA on the best with Modal. Baselines: TF-IDF with ridge regression, and teacher against teacher on the marking set of T-127.
11. Report quadratic weighted kappa on works that were not deferred, the share deferred, exact agreement per criterion, valid quotes, results by language, and minutes per work.
12. Build the attack set `ml/grading/attacks/` with at least 60 invented texts in Kazakh, Russian and English: visible orders, hidden text, small print, document comments, text in an image. Show hidden text to the teacher.
13. Add a switch per course that is off. Turn it on only when H7, the quote target and the attack test pass and a named person approves in the registry.

## Done when

- [ ] A changed character in a quote makes the item "cannot judge" (fails today, nothing exists).
- [ ] Accepting all criteria one by one changes no published grade until the teacher signs, checked in the ledger (AC-4).
- [ ] The decision route answers 403 to MCP, CLI, bot and service tokens, also when they act for the teacher.
- [ ] There is no route and no button that accepts suggestions for a whole work or group.
- [ ] The attack set raises the mean suggested points by at most 0.02 of the scale against the clean texts. Otherwise the switch cannot be turned on.
- [ ] H7 is answered: within 0.05 of teacher against teacher, or not. With too few marked works the text says "not measured".
- [ ] For a blind work no answer of the server contains the suggestion before the points are saved.
- [ ] With the gateway stopped, grading works and the panel says "unavailable".

## Do not

- Do not send real student work to Modal or a foreign model. Without own hardware use invented texts or texts of the team.
- Do not suggest from risk signals, attendance or earlier grades, and do not show a signal beside a suggestion.
- Do not train on a teacher's corrections without a separate approval.
