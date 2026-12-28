# T-072 The chosen direction is a tested set of tokens and components

Owner: Syrym. Phase: 3. Depends on: T-071. Size: L. YouTrack: LMS-122.

## Goal

A developer builds any Examory screen from tokens and accessible components, in light, dark and compact mode and in three languages, without writing a colour or a keyboard handler by hand. Requirements: NFR-14, NFR-15 and NFR-29.

## Read

- `documentation/web/design.md` (the direction chosen in T-071)
- `documentation/web/architecture.md` (parts "Languages", "Accessibility", "Tests")
- `documentation/engineering/performance.md` (web budgets)
- `.agents/library/web/accessibility-engineering/SKILL.md`
- `.claude/rules/web.md`

## Do

1. Write the token source `web/DESIGN.md` (values in the front matter, reasons in the text) and a build step in `web/packages/tokens` that makes CSS variables and a TypeScript map. Groups: colour, type, space, radius, line, duration, density. Code uses names by meaning, for example `text-muted` and `state-missed`.
2. Provide light and dark values and two densities: comfortable (row 48 px) and compact (row 32 px, for gradebook, review and administration). Dark mode has its own tested pairs and is not an inversion.
3. List every allowed pair of foreground and background. A unit test calculates contrast for each pair in both themes: 4.5:1 for text, 3:1 for borders of controls and graphical marks.
4. Let Tailwind read only our tokens and switch off its default palette. A lint rule refuses raw colour values and default palette classes in `web/apps` and `web/packages/ui`.
5. Build `web/packages/ui` on React Aria Components:
   - button, link, text field, number field, select, checkbox, radio group, form error summary;
   - dialog, confirmation with a consequence text, menu, tabs, toast for finished actions only;
   - table with a sticky first column that becomes a list on a phone;
   - page shell with navigation by role, skip link and page title;
   - states: loading, empty, error, stale with time, offline, no access;
   - status label (word first, colour second), deadline with time zone and "why" slot, changed value above the crossed-out old one.
6. Dates in forms: React Aria date fields use the browser `Intl`, which is wrong for Kazakh in Chromium. Build day, month and year inputs with own labels on `packages/format` for all three languages.
7. React Aria has built-in strings for Russian and none for Kazakh. Supply reviewed Kazakh strings for tables, drag and drop, dialogs and lists. If its public API does not allow this, write the finding into `documentation/web/architecture.md` and add own live-region texts.
8. Move the existing screens (sign-in, dashboard, quiz, risk list, risk review, course page of T-016) to the new components. Behaviour and tests stay.
9. Tests: axe and keyboard test for each component and state; about ten screenshots of key screens in one language; an overflow test with long Kazakh words, texts 40 % longer and 200 % zoom at 360 px.
10. Make one page `/design/components` behind `DESIGN_PREVIEW=1` with every component and state. Use it instead of Storybook, which stays out until a second person needs it.

## Done when

- `pnpm -C web test` runs the contrast test over all token pairs in both themes, and one deliberately weak pair fails it. The input border of #66 has 1.25:1, so the present values fail.
- A raw colour such as `#1f3a5f` or a class such as `bg-indigo-500` in a component fails `pnpm -C web lint`.
- Each component passes its keyboard test: reach, use, leave, and focus returns after a dialog closes.
- axe finds no violation on `/design/components` in light, dark and compact mode, with the contrast rule switched on.
- At 200 % zoom and at 360 px the overflow test finds no clipped text and no horizontal scroll outside tables.
- A Playwright run in Chromium with `kk` finds no text such as `M12` and no English screen-reader message.
- One changed token changes `app`, `exam` and `public-site` after a build.
- JavaScript of each application route stays within 170 KB compressed (target in `performance.md`).

## Do not

- No gradebook grid, PDF viewer, code editor or chart here. They come with their own screens.
- Do not add a second component library or a global store.
- No colour as the only sign of a state, no red for a risk signal, no animation on page arrival.
- Do not change the chosen direction. A wish for another look goes to the owner.
