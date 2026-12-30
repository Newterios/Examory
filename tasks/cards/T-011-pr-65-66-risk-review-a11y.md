# T-011 #65 and #66: risk review shows all evidence and the accessibility claims are true

Owner: Syrym. Phase: 0. Depends on: T-010. Size: L. YouTrack: LMS-47, LMS-48.

## Goal

A teacher sees the complete evidence of a signal and knows that signals are not calibrated yet. What the project says about accessibility was really checked.

## Read

- `web/src/components/grading/RiskReviewDetail.tsx` and `web/src/components/grading/RiskListPanel.tsx` (branch `LMS-48-web-a11y-states`)
- `web/src/app/risks/[riskId]/page.tsx`
- `web/src/__tests__/a11y-and-states.test.tsx` and `web/src/test/a11y.ts`
- `web/docs/accessibility-checklist.md`
- `documentation/architecture/services/anomaly-scorer.md`
- `documentation/web/design.md`

## Do

#65: branch `LMS-47-web-risk-review`, base `LMS-46-web-quiz-taking`. #66: branch `LMS-48-web-a11y-states`, base `LMS-47-web-risk-review`. Merge in this order; after each parent set the base to `main` and first bring `origin/main` into the branch.

Part 1, #65:

1. Evidence. `formatExtraFeatureValue()` prints a list of objects as "[object Object]", and evidence without `features` is reported as missing, which is false. Choose the view by `category`:
   - `risk.behavior_anomaly`: the present values, and for `features.per_question` (from #42) a table with question number (`question_index` + 1), time of the first answer, reference median, fast limit, fast yes or no, changed yes or no;
   - `risk.plagiarism` (from #48): each entry of `matches` with other submission, similarity and its `overlap_spans` with token counts; the texts themselves come with T-022;
   - unknown shape: "This evidence type is not supported here yet".
2. References. `reference_scope` can be `item_train`, `global_train` or `unavailable`. For `global_train` write "compared with simulated data", for `unavailable` "no reference", never 0. Show `peer_comparison` from T-007 as "not compared, close to the deadline".
3. Label. Above each anomaly signal and in the list write: "Experimental signal. The model is not calibrated and marks ordinary attempts too. It is no proof." Keep the sentence that a decision does not change a grade.
4. Admin. The specification gives admins no evidence by default. Remove the admin view in `risks/[riskId]/page.tsx`, the card "Risk review" for admins in `dashboard/page.tsx`, the read-only text in `RiskReviewDetail.tsx` and the README lines. An admin who opens the address sees a clear refusal, and no request for evidence is sent.
5. Reload. The effect depends on the user object: every token refresh loads the signal again, writes another `risk.evidence_viewed` audit row, and a failed reload removes the form with the typed reason. Depend on user id and role, load evidence only after a user action, and keep form and text on a background error.
6. List. `handleLoadMore()` is not cancelled when a filter changes, so rows of the old filter appear. Abort the request or ignore answers of an old filter. Open the list with the filter Open, because the server returns the oldest first.
7. Texts: remove requirement numbers such as FR-25 and NFR-16 from the screen; do not show "Attempt summary is not available yet" for a submission signal.

Part 2, #66:

8. Tests that do what they are named. "populated, stale, empty, and error" checks two of four states, "aged-stale and error" one of two, and no test renders a page from `src/app`. Add the missing states and render the real pages: login, dashboard, quiz, attempt, risk list, risk detail, each while loading and with an error.
9. Titles. Every page has the title of the sign-in page, because only `web/src/app/layout.tsx` sets one. Give each route its own through a server `page.tsx` or a segment layout, for example "Risk review · Examory". No student name or id in a title.
10. Contrast. The rule is switched off in `web/src/test/a11y.ts`, since jsdom cannot measure it. Measured from the tokens: "Last updated" in `FreshnessBanner.tsx` about 4.1:1, placeholders 3.1:1, input borders 1.25:1. Remove the `/90` and `/70` opacity, choose a darker border for inputs, and add a unit test that calculates text pairs (at least 4.5:1) and control borders (at least 3:1) from `web/src/app/globals.css`.
11. Behaviour: remove `role="status"` from `<main>` in the dashboard; after Next and Previous move the focus to the new question; do not mark e-mail and password as invalid when the network or a limit is the reason.
12. Do the manual checks of the checklist at 360 px, 1440 px, 200 % zoom, keyboard only and with one screen reader. Write date, browser, person and result per line. A check nobody did stays "not done".
13. Run one confirm and one dismiss against `make m4`. Get one review for each, merge after the user's yes.

## Done when

- The workflow `web` is green for both branches, and both are merged.
- Test: evidence with `per_question` shows a table and the page contains no "[object Object]". Fails today.
- Test: plagiarism evidence never shows "No structured evidence measurements". Fails today.
- Test: two token refreshes and one failed background request leave the typed reason in place and cause one evidence request. Today three requests and an empty form.
- Test: a late "Load more" answer after a filter change adds no row. Fails today.
- Test: each route has a different title, and the contrast test passes. Both fail today.
- Each line of `web/docs/accessibility-checklist.md` has a test name or a date with result, or says "not done".

## Do not

- Do not show a calibrated probability or the words "cheated" and "guilty".
- Do not add a grade field to the risk screen. Grades stay a separate action (T-020).
- Do not show student names; no endpoint gives them to a teacher yet.
- Do not redesign the screens. T-071 and T-072 do that.

## Status note (2026-12-30)

Status: **blocked**. All doable Part 1 (`LMS-47-web-risk-review`, commit `bb581523a18e2c3ee317e10c02d9027b607bf019`) and Part 2 (`LMS-48-web-a11y-states`) code fixes, tests, and honest checklist updates are implemented locally:
- Part 1 (#65): category-aware evidence views (`risk.behavior_anomaly` `per_question` table, `risk.plagiarism` `matches`/`overlap_spans`, neutral fallback for unknown types); `reference_scope` (`global_train` -> `"compared with simulated data"`, `unavailable` -> `"no reference"`) and `peer_comparison` deadline label; experimental uncalibrated anomaly notice in detail and list; admin access removed (`INV-06`) across `/dashboard`, `/risks`, `/risks/[riskId]`, `RiskReviewDetail`, and `README.md` with zero API requests sent for admins; single evidence fetch on `user?.id`/`user?.role` keeping typed comment across failed reloads; default `Open` list filter with `AbortController` + generation guard discarding stale `Load more` rows; removed requirement numbers and attempt-summary-missing copy on submission signals.
- Part 2 (#66): expanded `a11y-and-states.test.tsx` to cover all named states (`populated`, `stale`, `empty`, `error`, `aged-stale`) and all 6 real `src/app/` pages in loading & error states; added unique static per-route `metadata.title` layouts + `route-titles.test.ts`; added `--border-control: #767e8a`, removed `/90`, `/70`, `/60` text opacity fading, and added `contrast.test.ts` computing WCAG 2.2 AA ratios from `globals.css`; moved `role="status"` off `<main>` in `dashboard/page.tsx`, moved focus to question container on Next/Previous in `QuizRunner.tsx`, and scoped `aria-invalid` in `LoginForm.tsx` strictly to validation and `401`/credential errors; fixed two defects caught in headless Chrome (`min-h-[44px]` on the header brand `<Link href="/dashboard">` across the 4 inner pages and `flex items-start` icon alignment in `FreshnessBanner.tsx` at 360 px); updated `web/docs/accessibility-checklist.md` honestly.

Browser verification (2026-12-30, `Chrome/159.0.8154.113`, standalone Next.js `16.5.3` build with temporary local mock gateway on `localhost:3011` -> `127.0.0.1:18000`):
- All 6 routes (`/login`, `/dashboard`, `/quizzes/quiz-1`, `/attempts/att-1`, `/risks`, `/risks/risk-1`) checked at `360x800`, `1440x900`, and `720x450` (`deviceScaleFactor: 2`, 200% zoom reflow): zero horizontal page overflow, zero controls `< 44 px`, zero `[object Object]`, zero `console.error`/`pageerror`, and unique `<title>` per route (`per_question` table scrolls inside `.overflow-x-auto` at 360 px).
- Keyboard-only walkthrough verified `SkipLink` -> `#main-content`, `/login` sign-in, `QuizRunner` Next/Previous focus move to `<section tabindex="-1">`, `"Submit quiz"` dialog `Tab`/`Shift+Tab` trap + `Escape` focus restore, `/risks` filter buttons, and `/risks/risk-1` reason textarea + confirm button.
- Kazakh glyphs (`Ә, Ғ, Қ, Ң, Ө, Ұ, Ү, Һ, І`) verified via `CSS.getPlatformFontsForNode` and screenshot inspection as custom `Geist` / `Geist-SemiBold` with zero fallback.

Blocked on:
- **Live `make m4` run** (one confirm and one dismiss) waits on `T-010` / `T-008` (PR #31).
- **Screen-reader smoke check** (NVDA/VoiceOver on `aria-live` timer milestones and alerts) remains `not done` in `web/docs/accessibility-checklist.md`.
- **Reviews & merges** for PR #65 and PR #66 wait on T-010/T-008 and user approval.
