# T-154 Free and file answers in a quiz are scored by the teacher by criteria

Owner: Aitbek. Phase: 3. Depends on: T-064, T-067, T-087, T-088. Size: L. YouTrack: LMS-145.

## Goal

A teacher adds a question with a free answer or a file answer to a quiz and scores it by a rubric. Until each of these answers has points, the result stays open: the student sees "partly checked" and no final score. Requirements: FR-253, FR-256.

## Read

- `documentation/product/exams.md`
- `documentation/product/assignments.md` (sections "Question types" and "Rubric")
- `documentation/security/grade-ledger.md`
- `documentation/architecture/files.md`
- `documentation/ml/serving.md` (states that a teacher sees)

## Do

1. Add the types `free_text` and `file` to the registry of T-087. In place of a key they carry a rubric: criteria with title, maximum and optional levels. The maxima sum to the points of the question. "Explain this code" is a `free_text` question with code in its content. The interface of a type gets the mark "scored by a person", and the service never calls `Score` for it.
2. `free_text`: plain text, a limit of characters set by the teacher, Unicode NFC. Answers go through the log of T-049 and T-086, so work without a network is the same as for the other types.
3. `file`: use the upload of T-057 with purpose `submission` and the attempt with the question as its target. `files` accepts the attempt token of T-048 for this one target until the attempt ends; add this to `documentation/security/access.md`. The answer in the log holds only file id, size and SHA-256. When `files` is down, all other answers are saved as before and this question says "file not saved". A file that is complete after the deadline is late like any other answer.
4. Result of an attempt: `partly_checked` while an answer waits for points, then `checked`. After the hand-in the service scores the automatic types at once. While the state is `partly_checked`, no route returns a total or a percentage to the student, and the release settings of T-087 cannot open it.
5. Contract: add the optional field `unscored_points` to `quiz.submitted` with `.agents/skills/change-contract/SKILL.md`, consumers first. Analytics (T-110) leaves such an attempt out of averages until `grade.assigned` arrives. The scorer leaves both types out of its features, as for every type without a measured error rate.
6. Grading page in `web/apps/app`: a list by question with all answers of a group, the rubric beside the answer, "next without points" by keyboard. Points and comments are drafts in `gradebook` through the form of T-064, one criterion per question part. An assistant may enter drafts for own groups. A file opens as the clean copy of T-067.
7. Publishing: the automatic points stay a proposal. Proposal and drafts form one result per student, and the teacher publishes the group with the passkey step of T-043. An empty answer has the state "no answer". The teacher can confirm zero for all empty answers in one action; nothing becomes zero by itself.
8. Renderer and editor in `web/packages/questions` with a review by Syrym: a text field with a character count, a file field with the states of T-078, and the criteria visible before the first answer.
9. Import: if T-089 is on main, map `essay` of Moodle XML and GIFT to `free_text`. The imported question has no rubric, and a quiz with it cannot be published before the teacher adds one.
10. Update the tables of question types in `documentation/product/assignments.md` and `documentation/product/exams.md`.

## Done when

- A quiz with one choice question and one free answer shows "partly checked" and no total until the teacher has saved points and published. It fails today, because no such question type exists.
- A scan of all student answers during `partly_checked` finds no total, no percentage and no draft.
- A free answer typed without a network for 5 minutes arrives complete, with Kazakh letters and emoji.
- With `files` stopped, a file answer says "file not saved", and every other answer of the attempt is saved and handed in.
- The attempt token uploads a file for its own question only. Another attempt, another purpose and a closed attempt are refused.
- 30 answers to one question can be scored by keyboard only, and the group is published with one passkey touch.
- An attempt with these types gives "not assessed" for them and no behaviour signal.
- MCP, CLI and bot tokens are refused on the answers, the drafts and the grading list.

## Do not

- No points from a language model. Suggestions are T-126.
- Do not show risk signals on the grading page.
- No audio answers and no formula editor.
- Do not keep the content of a file in the browser log.
