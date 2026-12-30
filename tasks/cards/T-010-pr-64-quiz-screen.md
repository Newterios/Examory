# T-010 #64: the quiz screen shows the server time and never hides an unsaved answer

Owner: Syrym. Phase: 0. Depends on: T-009. Size: L. YouTrack: LMS-46.

## Goal

A student sees the time that the server will really give, also after leaving the page or closing the laptop. Before submitting, the student knows which answers are not saved.

## Read

- `web/src/components/quizzes/QuizRunner.tsx` (branch `LMS-46-web-quiz-taking`)
- `web/src/app/attempts/[attemptId]/page.tsx`
- `web/src/app/dashboard/page.tsx` and `web/src/components/quizzes/QuizStartCard.tsx`
- `services/quizzes/internal/domain/attempt.go`
- `docs/03_architecture/events.md`
- `documentation/product/exams.md`

## Do

Pull request #64, branch `LMS-46-web-quiz-taking`, base `LMS-45-web-login`. After #63 is merged set the base to `main` and first bring `origin/main` into the branch. Write the failing test first for each step.

1. Timer. The deadline is "now plus `remaining_ms` of the first load" and is calculated again when a hidden page becomes visible, so the clock jumps back to the old value.
   - Set the deadline only when a new server answer arrives, and subtract nothing by guess.
   - Load the attempt again on `visibilitychange`, `pageshow`, `focus` after a pause, and `online`. `QuizRunner` is keyed by `attempt.id` and ignores the new prop today; make it take over the new `remaining_ms`.
   - Count down with `performance.now()`. It may stop while a laptop sleeps, so it does not replace the reload.
   - A change of the computer clock must have no effect.
2. Automatic submit. At zero ask the server for `remaining_ms` first. If time is left, correct the timer and go on. If not, flush waiting answers, wait up to 1.5 s for running saves (the server accepts them for 2 s after the deadline), then submit.
3. Submit dialog. It counts answers on the screen. Before it opens, retry failed saves and wait for running ones. List each question whose answer is not on the server, with a link to it. Confirm is blocked until the student retries successfully or chooses "Submit without these answers" for the listed questions. The result page must not say that all answers were recorded when some were not.
4. False changes. Each click is saved at once, and the server counts each later save as a changed answer, an input of the risk model. Moving with arrow keys from A to D gives 3 changes; ticking 3 boxes gives 2. Save the settled choice about 800 ms after the last click or key, and at once on change of question, opening of the dialog, page hide and time zero. A waiting answer counts as "not saved yet" on the screen and in step 3.
5. Contract for step 4: the counting rule of the server stays the same. Describe in `docs/03_architecture/events.md` that the web client sends settled choices and that `time_since_shown_ms` includes this delay. All three members review it and decide whether it needs a new version.
6. Page reload. The effect in `attempts/[attemptId]/page.tsx` depends on the user object, and a failed background request replaces the running quiz by an error. Depend on user id and role. After the first load keep the quiz, the current question and failed answers, and show the error beside them. Use the same pattern in `dashboard/page.tsx` and `quizzes/[quizId]/page.tsx`; together with T-009 this closes the refresh loop.
7. Clearing. An empty list is refused by the server (`canonicalSelection` needs one option), while the screen shows "unanswered" and the old answer is scored. Keep the last box selected and show a hint.
8. Dashboard. It asks for 20 quizzes and ignores `next_cursor`, and the server returns the oldest first. Load all pages with a limit on their number, show open quizzes first, then upcoming, then closed. Ask Aitbek for a sorted endpoint as a later improvement.
9. Start card. The button depends on the browser clock read once, and `isStarting` stays set after a successful start. Let the server decide: keep the button active, show `quiz_not_open` and `quiz_closed` as clear messages, reset `isStarting`.
10. Remove the internal note "tracked separately" in `quizzes/[quizId]/page.tsx`. Rewrite the pull request text, which is cut in the middle.
11. Run the full student flow against `make m4`: start, leave, return, block the network, reconnect, submit, second attempt. Write down what was seen. Get one review, merge after the user's yes.

## Done when

- `npm run lint`, `npx tsc --noEmit`, `npm test` and `npm run build` pass in the workflow `web`.
- Test: 120 s quiz, leave for 13 s, return; the timer differs from the server by less than 1 s. Today it shows 2:00.
- Test: the computer clock jumps forward by 31 minutes and nothing is submitted. Fails today.
- Test: a save answers 500; the dialog names the question and does not submit without a decision. Fails today.
- Test: arrow keys from A to D cause one save, three ticked boxes cause one save. Today 4 and 3.
- Test: a 429 during the background reload keeps the quiz and the question number. Fails today.
- Test: 45 assigned quizzes in three pages; the newest open one is on the dashboard. Fails today.
- `gh pr view 64 --json state` shows `MERGED`.

## Do not

- Do not build an offline log of answers. T-049 and T-086 do that.
- Do not send `client.*` events here. The collector arrives with T-023.
- Do not change how quizzes counts changes, and do not add a course page. T-016 adds it.
- Do not let the browser decide that time is over without the server.
