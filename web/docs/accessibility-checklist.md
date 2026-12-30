# Examory Web Client — Accessibility & UI States Checklist (`LMS-48`)

Each line below cites an automated check that passed on this branch or explicitly says `not done`. No manual browser claim is made without a recorded browser run.

## Automated checks (`vitest` + `axe-core` + CSS contrast + route metadata)

| Check | Test / Source | Result |
|---|---|---|
| `SkipLink` targeting `#main-content` | `src/__tests__/a11y-and-states.test.tsx` — `renders SkipLink targeting #main-content with no axe violations` | passed |
| `LoginForm` validation & `aria-invalid` scoping (not set on network/`429`/`5xx`) | `src/__tests__/a11y-and-states.test.tsx` — `LoginForm marks aria-invalid on validation and 401 credentials, not on network/429/5xx` | passed |
| `QuizStartCard` `Asia/Almaty` timezone & axe | `src/__tests__/a11y-and-states.test.tsx` — `QuizStartCard passes axe and shows explicit Asia/Almaty timezone` | passed |
| `QuizRunner` focus move on Next/Previous & submit modal `Tab`/`Shift+Tab` trap + `Escape` | `src/__tests__/a11y-and-states.test.tsx` — `QuizRunner moves focus on Next/Previous and traps Tab focus in submit modal` | passed |
| `AttemptResultView` submitted & timed-out states | `src/__tests__/a11y-and-states.test.tsx` — `AttemptResultView passes axe for submitted and timed-out states` | passed |
| `RiskListPanel` populated, stale, empty, and error states | `src/__tests__/a11y-and-states.test.tsx` — `RiskListPanel passes axe across populated, stale, empty, and error states` | passed |
| `RiskReviewDetail` teacher open, admin refusal, and reviewed states | `src/__tests__/a11y-and-states.test.tsx` — `RiskReviewDetail passes axe for teacher open, admin refusal, and reviewed states` | passed |
| `FreshnessBanner` aged-stale and error states | `src/__tests__/a11y-and-states.test.tsx` — `FreshnessBanner passes axe in aged-stale and error states` | passed |
| All 6 `src/app/` pages in loading and error states (no `role="status"` on `<main>`) | `src/__tests__/a11y-and-states.test.tsx` — `renders all 6 app pages in loading and error states with no axe violations and no role=status on main` | passed |
| Unique per-route `<title>` metadata without student identifiers | `src/__tests__/route-titles.test.ts` — `exports a unique static Examory title for every route without student identifiers` | passed |
| WCAG 2.2 AA contrast ratios from `globals.css` (text `>= 4.5:1`, `--border-control >= 3.0:1`, no opacity fading on `FreshnessBanner` or `LoginForm`) | `src/__tests__/contrast.test.ts` — `globals.css WCAG 2.2 AA contrast ratios` | passed |
| `axe-core` colour-contrast rule in jsdom | `src/test/a11y.ts` (`color-contrast: { enabled: false }` because jsdom has no layout/canvas rendering) | not done in jsdom (covered by `contrast.test.ts` on token pairs) |

## Manual browser & live checks

| Check | Date / Browser / Person | Result |
|---|---|---|
| 360 px mobile width (no horizontal overflow on all 6 routes) | — | not done |
| 1440 px desktop width layout review | — | not done |
| 200% browser zoom readability and non-overlap | — | not done |
| Keyboard-only end-to-end walkthrough across live pages | — | not done |
| Screen reader smoke check (`aria-live` timer milestones, alerts) | — | not done |
| Kazakh glyph visual check (`Ә, Ғ, Қ, Ң, Ө, Ұ, Ү, Һ, І`) in Geist | — | not done (subsets verified in `next/font/google` metadata and build) |
| Confirm and dismiss risk review against live `make m4` stack | — | not done (blocked on `T-010` / `T-008`) |
