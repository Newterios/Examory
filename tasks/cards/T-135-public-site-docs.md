# T-135 A public site explains Examory in three languages

Owner: Syrym. Phase: 6. Depends on: T-072, T-099, T-102, T-134. Size: L. YouTrack: LMS-183.

## Goal

A visitor, student, teacher or developer reads on a static site in Kazakh, Russian and English what Examory does, what a risk signal means and where its limits are, and how to connect an AI client, the console tool and Telegram. Requirements: FR-399, FR-400, FR-402, FR-403, FR-409.

## Read

- `documentation/web/visibility.md` (rules for a public page)
- `documentation/web/architecture.md` (public site as a separate deployment)
- `documentation/web/design.md`
- `documentation/ml/results-today.md` (honest numbers and their limits)
- `documentation/product/agents-and-bots.md` (what MCP, CLI and bot can and cannot do)
- `documentation/engineering/performance.md` (public budgets)

## Do

1. Fill `web/apps/public-site`, the static skeleton of T-070, with the shared tokens, components and message files. Use its own origin, container and release. It has no session, no cookie of the application and no network access to internal services.
2. Choose the generator by measurement and record the choice in `documentation/web/architecture.md`. The budget is 90 KB of compressed JavaScript (target). A bare Next.js 16.5.3 page was measured at 136 KB gzip, so Next.js with full hydration misses it. Compare plain HTML output with React islands, for example Astro with its React integration. T-070 allows this change of framework.
3. Pages: product, how a signal is made and reviewed, research results and model cards, privacy notice, help, API reference, contact. Paths start with `/kk`, `/ru`, `/en`.
4. One sample signal on the landing page. Show observed and expected values, sample size, false-positive rate, honest explanations and the sentence "A reason to look, no proof." Mark the data as invented. Without scripts the page shows the same content as a table.
5. Results: every number links to its file in the repository, simulated results are called simulated, and negative results stay, for example that the calibrated rule finds 13.4 % of simulated cheating at 2.5 % false positives.
6. Guides in four kinds: tutorial, how-to, reference, explanation. Student: exam without network, excuse, defence sign-up. Teacher: syllabus, rubric, publishing with a passkey, reading a signal. Operator pages stay in the repository.
7. Setup guides for Claude, Claude Code, ChatGPT, VS Code and `examoryctl`, each with the date of the last check and a list of what the tool cannot do: no writing of grades or attendance, no attempts, no signals. Add three sample courses, two with group overlays, validated by `examoryctl validate` in CI.
8. API reference is generated at build time from the OpenAPI files of T-031. Internal routes and routes of integrity-review are left out by an allowlist, and a test checks the output.
9. Content comes from Markdown in the repository. Text of teachers is never compiled as code. A public catalogue (FR-404) and public news (FR-405) stay behind a switch that is off until the university agrees; this card builds the switch only, see `documentation/product/ideas.md`.
10. Script policy without inline exceptions. Search on the site works from a static index and has a plain list of pages as fallback.
11. A Kazakh text by a machine is marked "needs review" and blocks the release until a speaker has read it. List reviewer role and date.
12. Test the setup guides with one student and one teacher who did not write them. The owner invites them.

## Done when

- The build produces every page in three languages, and a check fails when one language is missing. This fails today: no public site exists on any branch.
- With JavaScript switched off a script reads the same main text on every page.
- A browser run over all pages reports zero violations of the content policy and zero axe violations.
- JavaScript, CSS, HTML and font sizes are inside the public budgets, or the build fails.
- A scan of the build finds no names from the test lists, no university address, no internal route and no unlinked number in the results pages.
- The three sample courses pass `examoryctl validate` in CI.
- Both test readers finish the connection guide without help, or the guide is changed and tried again.

## Do not

- Do not publish or buy a domain without the owner's yes.
- Do not name the university, staff or partners as users or supporters without written permission.
- Do not write claims such as "detects cheating" or invented quotes and user numbers.
- Do not add analytics cookies or third-party scripts.
- Do not do crawler settings and webmaster tools here. This is T-146.
