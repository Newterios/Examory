# T-079 Excuses, appeals and retakes are handled on one desk without paper

Owner: Syrym. Phase: 3. Depends on: T-063, T-065, T-074. Size: L. YouTrack: LMS-129.

## Goal

A student files a request on a phone and always knows its state and the next step. The dean's office reviews, asks back, decides, issues orders and confirms admission on one desk. A teacher sees "excused by order" and nothing about the reason. Requirements: FR-138 to FR-161, FR-308 to FR-314.

## Read

- `documentation/product/excused-absence.md`
- `documentation/security/invariants.md` (INV-11, INV-13, INV-31)
- `documentation/security/access.md` (parts "Roles and capabilities", "Step-up")
- `documentation/security/privacy.md`
- `documentation/security/grade-ledger.md` (part "Indirect changes")

## Do

1. Request centre `/requests` for a student: one list with excuse, appeal, question about a criterion, FX retake and objection to admission. Columns: kind, subject, state, next step, date. Each state has its own text and says who acts next.
2. New excuse `/requests/new/excuse`: covered days, a time range or named lessons, type of reason, document (PDF, JPEG or PNG, also from the camera), separate consent text with its version. Before sending, show the lessons, deadlines and defence places that the dates touch.
3. Upload the document only through the route of service `absence` (T-059) and its own upload host. Never send it to `files`, never keep it in IndexedDB or cache storage, and drop the preview when the student leaves the page.
4. States: draft, submitted, in review, information needed, withdrawn, rejected with a reason, accepted, order issued, revoked. A student can withdraw before the decision, answer a question, and object to a rejection.
5. Result page after the order: excused lessons, moved deadlines, released defence place with a link to choose a new day (screen of T-080, once merged), and what did not change.
6. Office desk `/office/requests`, for the assigned officers of the school: queue with filters in the URL, age of the request, late marker, notice about a certificate that was used before. The list shows no reason and no document.
7. Opening a document needs a fresh passkey check and a purpose chosen from a list. Show the document in a sandboxed frame with `Cache-Control: no-store`, without a download button, and show that the opening is recorded. The view closes when the fresh check expires.
8. Decision: accept, reject with a reason, ask for information. Order: number, date, signer, covered time, for one request or for several accepted ones. Before issuing, show the effect counts from T-063: lessons, deadlines, places, proposals for published grades. Issue and revoke need a fresh passkey check and send one idempotency key.
9. Revocation is a new order. The page explains what returns and what stays: work handed in and a finished defence stay valid.
10. Admission list `/office/admission/{runId}`: for each student the computed result with rule, value and threshold, and the changes since the last confirmation. "Confirm" is blocked while held lessons have no marks; list these lessons with their teachers. A person confirms, the calculation alone never does.
11. Appeals and questions: the student chooses the grade and the criterion, sees the last date, and reads the answer with its reason. The person who answers sees the first grader and cannot decide alone when they are the same. An accepted appeal opens the normal correction of T-044.
12. Teacher view: "excused by order", order number, date, covered lessons and the mark history. No reason, no type of reason, no link to the request.
13. Rendering by role happens on the server. A field that a role may not see is absent from the answer of the API.

## Done when

- A Playwright test runs the whole path: student sends a request at 360 px, officer asks back, student answers, officer accepts and issues the order, student opens the result page, teacher sees the order number. Today no such screen exists.
- A test certificate and request contain marker words. A search over all answers to teacher, administrator and another student, page titles, URLs, logs and notices finds none of them.
- An officer cannot decide an own request, and an officer of another school gets 404.
- Opening a document with an old session is refused. With a fresh check the access record holds officer, time and purpose.
- One batch order for three students gives three results, and each student sees only the own line.
- Pressing "issue" twice, or a lost answer, gives one order.
- The admission list with one unmarked held lesson cannot be confirmed, also by a direct request.
- After leaving the document view, back button, cache storage and IndexedDB hold no document.
- axe, keyboard-only and 200 % zoom checks pass in `kk`, `ru` and `en`.

## Do not

- No automatic decision, no reading of a certificate by a model, no diagnosis field.
- No points and no grade on these pages except the published value that an appeal names.
- No order number format, term or threshold in code. They are settings of the university.
- No test data that looks like a real medical document of a real clinic.
