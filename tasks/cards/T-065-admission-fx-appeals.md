# T-065 Admission, FX retake, appeals and grade questions have a visible path and a person who decides

Owner: Yerdaulet. Phase: 2. Depends on: T-063, T-064. Size: L. YouTrack: LMS-115.

## Goal

A student sees early whether the final exam is open and why. A named person confirms the list, retakes follow the state rules, and a question or an appeal about a grade gets a reasoned answer.

## Read

- `documentation/product/excused-absence.md`, sections "Admission to the final exam and the final day" and "Hard cases"
- `documentation/security/grade-ledger.md`
- `documentation/product/academic-model.md`, section "Grading scheme"
- `documentation/security/access.md`

## Do

1. Requirements: FR-303 and FR-308 to FR-314 in `documentation/product/requirements/grades.md`. The admission list, questions and appeals live in `services/gradebook`. Final controls and retake enrolments live in module `academics` of core.
2. Table `admission_line` (append-only revisions): enrolment, computed state `admitted`, `not_admitted` or `pending`, inputs, rule version, decided by, order id. Each refusal lists rule, value and threshold. Inputs are the points, the attendance percentage with its counts (T-056) and missing required work.
3. The rules are versioned data of the university: smallest points, attendance threshold, required components. Ship no default, because no official public rule was found. Without a rule the list shows the values and cannot be confirmed.
4. The preview is calculated again when points, attendance or an order change. A confirmed line that would now differ gets the mark "changed" and goes back to the person who confirms. Old and new values stay visible.
5. `POST /admissions/{run}/confirm` is for the registrar or an authorised officer of the dean's office, with a fresh passkey check over the hash of the list. It is refused while a held lesson is unmarked; the answer names these lessons. The calculation alone never closes the exam for anybody.
6. A student sees the own line before confirmation and can object. A person answers within three working days (working days from the calendar of T-050). Late answers appear on an overdue list.
7. `final_control` in `academics`: enrolment, kind `main`, `makeup` or `fx_retake`, date, basis order id. Database rules: one main control, at most one FX retake, a make-up only with an order as its basis. A make-up does not use up the FX retake.
8. Results by [order 595](https://adilet.zan.kz/rus/docs/V1800017657): 50 and more passes, 25 to 49 is FX with one retake of the final control, 0 to 24 is F. After F the student enrols again; the new enrolment points to the first with `retake_of`, and both results stay visible. Store the letter scale as a versioned table, first version from the annex of the order.
9. After the run is closed only the registrar can open a case, together with a second person. This is also the way for an order that arrives late (`needs_registrar` from T-063).
10. Question about one criterion: `grade_question` with target entry, criterion, text, answer. The answer changes no points. A window in days is a setting.
11. Appeal: `grade_appeal` with ledger entry, text, state `submitted`, `in_review`, `upheld`, `rejected` or `withdrawn`, people and reason. One appeal per entry. The first examiner cannot be the only decider. The time window is a setting; a late appeal is refused with the last date in the answer.
12. An upheld appeal opens a normal correction of T-044 with reason and second person. The switch "an appeal cannot lower a grade" is a setting and is checked again at the correction.
13. Guard each state machine with a Go function and a trigger on INSERT and UPDATE.
14. Publish the events with ids only: admission confirmed, final control scheduled, appeal opened, appeal decided. Add the schemas with the contract skill. Notices are neutral.

## Done when

- The preview of a synthetic run shows for each refused student rule, value and threshold. It fails today, because no admission code exists.
- Confirming with one unmarked lesson answers 409 and names the lesson.
- An order after the confirmation marks the line as changed, keeps the old values and does not change the confirmed state by itself.
- The database refuses a second FX retake and a make-up without an order.
- Boundary tests: 24, 25, 49 and 50 points give F, FX, FX and a pass; the letters equal the table of the order.
- The first examiner gets 403 as the only decider; an appeal one minute after the window is refused with the date.
- With the switch on, a correction from an appeal to a lower value is refused.
- No route of questions, objections or appeals writes a ledger entry: a test compares the ledger before and after.
- Tokens of MCP, CLI and bot are refused on every write route of this task.

## Do not

- No screens (T-079, T-082). No disciplinary decisions.
- Do not present numbers from an unofficial guide as rules of the university.
- Do not confirm, refuse or enrol anybody automatically.
