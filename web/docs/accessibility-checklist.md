# Examory Web Client — Accessibility & UI States Checklist (`LMS-48`)

Covers **`NFR-14`** (keyboard navigation, visible focus, labeled controls, text alternatives, non-color-only status indicators, 200% zoom) and **`NFR-15`** (360 px and 1440 px widths, explicit loading / empty / error / stale states, explicit timezone) across the three M4 web screens:

1. Login (`/login`)
2. Quiz taking (`/quizzes/[quizId]`, `/attempts/[attemptId]`)
3. Risk review (`/risks`, `/risks/[riskId]`)

## Automated checks (`vitest` + `axe-core`)

Verified by `src/__tests__/a11y-and-states.test.tsx`:

| Screen / Component | States tested with `axe-core` | Result |
|---|---|---|
| `SkipLink` | Renders link targeting `#main-content` | Covered |
| `LoginForm` | Default, client validation error (`aria-invalid` + `aria-describedby` + focus) | Covered |
| `QuizStartCard` | Open quiz with `Asia/Almaty` window and `Start attempt` | Covered |
| `QuizRunner` | Active question (single choice + progress bar + timer), submit modal open with `Tab`/`Shift+Tab` focus trap & `Escape` focus return | Covered |
| `AttemptResultView` | Submitted with score, timed out with hidden score | Covered |
| `RiskListPanel` | Populated, empty (`FR-28` notice), error + retry, stale refresh preservation (`FreshnessBanner`) | Covered |
| `RiskReviewDetail` | Teacher open, admin read-only, reviewed (immutable record) | Covered |

## Requirement matrix (`NFR-14` & `NFR-15`)

| Criterion | Implementation | Verification |
|---|---|---|
| Skip navigation | `SkipLink` in `RootLayout` targeting `<main id="main-content" tabIndex={-1}>` on every route | Automated test |
| Visible focus | Global `:focus-visible { outline: 2px solid #1F3A5F; outline-offset: 2px; }` in `globals.css` | Code review + manual check |
| Labeled controls & errors | `<label htmlFor>`, `<fieldset>`/`<legend>` for quiz options, `aria-invalid` + `aria-describedby` on `LoginForm`, `RiskListPanel` filters, and `RiskReviewDetail` reason textarea | Automated `axe-core` tests |
| Modal focus trap | `QuizRunner` submit confirmation modal traps `Tab` / `Shift+Tab`, dismisses on `Escape`, and restores focus to trigger | Automated test |
| Non-color-only indicators | Every severity, review status, save state, timer warning, and quiz state uses Lucide icon + explicit text label | Automated tests + code review |
| Loading / empty / error / stale | `role="status"` / `aria-busy="true"` loading states, explicit empty states (`FR-28` copy on `/risks`), retryable error alerts, `FreshnessBanner` keeping prior data on failed refresh | Automated tests |
| Explicit timezone | All quiz open/close, submission, attempt finalized, signal occurred/received, review, and last-updated timestamps formatted in `Asia/Almaty` | Automated tests |
| Touch targets & contrast | All interactive controls `min-h-[44px]` (`44 × 44 px` on mobile question navigator & password toggle); `#111827` / `#5B6472` on `#FFFFFF` and `#FFFFFF` on `#1F3A5F` per `student_design_tokens.md` | Code review + manual check |

## Manual QA checklist (to confirm in browser before final defense)

- [ ] **360 px mobile width:** no horizontal overflow on `/login`, `/dashboard`, `/quizzes/[quizId]`, `/attempts/[attemptId]`, `/risks`, `/risks/[riskId]`.
- [ ] **1440 px desktop width:** balanced single/two-column alignment with max-width `1040 px`.
- [ ] **200% browser zoom:** controls remain readable, clickable, and non-overlapping; header links wrap or remain reachable.
- [ ] **Keyboard-only walkthrough:** Tab through `SkipLink` → Login → Dashboard → Quiz start → Questions/options → Submit modal (`Tab` trap + `Escape`) → Risk list filters → Risk review Confirm/Dismiss.
- [ ] **Screen reader smoke check:** `aria-live="polite"` timer announces only at 5 min and 1 min milestones; form errors read as alerts.
