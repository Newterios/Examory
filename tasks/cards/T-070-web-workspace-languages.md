# T-070 Web workspace with three apps, a generated API client and three languages

Owner: Syrym. Phase: 3. Depends on: T-031, T-038. Size: L. YouTrack: LMS-120.

## Goal

A developer runs one command and gets three separate builds (application, exam client, public site) that share tokens, components, formats, messages and API types. Every interface text exists in Kazakh, Russian and English with correct plurals, dates and sorting (NFR-30), and CI refuses a missing key or a hand-written API type.

## Read

- `documentation/web/architecture.md` (parts "Data layer", "Languages", "Tests")
- `documentation/web/design.md` (part "Type")
- `documentation/engineering/commands.md` (part "Web client")
- `web/package.json`, `web/next.config.ts` (on main after #63)
- `.claude/rules/web.md`

## Do

1. Turn `web/` into a pnpm workspace. Keep the folder name, so that rules, CI paths and links stay valid:
   - `web/apps/app`: the present Next.js client, moved with `git mv` and no change of behaviour;
   - `web/apps/exam`: a React and Vite skeleton with base path `/exam/` and one status page. Its content is T-086;
   - `web/apps/public-site`: a static skeleton with `/kk`, `/ru` and `/en`. Its content is T-135, which may replace the site framework;
   - `web/packages/tokens`, `ui`, `format`, `messages`, `api-client`.
2. Move the CSS variables of `globals.css` into `packages/tokens`, and `SkipLink` and `FreshnessBanner` into `packages/ui`. Do not change the look.
3. Root scripts: `dev`, `lint`, `typecheck`, `test`, `build`, `e2e`. Pin the pnpm version, replace `package-lock.json`, use exact versions, forbid lifecycle scripts except a written allowlist, and set the minimum release age to 7 days. Security fixes are the written exception.
4. Give each app its own image, health endpoint, Compose service and size limit. Gateway: `/exam/` goes to the exam files, the application host to `app`. The public site has its own host name and no session cookie.
5. Generate types from the OpenAPI files of T-031 (`openapi-typescript`, `openapi-fetch`) into `packages/api-client`. Commit the result and let CI fail when a new run gives a diff.
6. Replace the types and request code in `lib/auth`, `lib/quizzes` and `lib/grading` (`api.ts`, `types.ts`). Keep their rules: the fetcher is an argument, `If-Match` on reviews, one idempotency key per action.
7. Map each problem `code` of RFC 9457 to a message key. An unknown code shows a neutral text and the request id.
8. Add next-intl with ICU messages in `packages/messages/{kk,ru,en}.json`. The exam client reads the same files. Move every visible string out of the components. Set `<html lang>` to the language shown; today it is always `en`.
9. The application takes the language from a user setting stored on the server, with a switch in the header and on the sign-in page. If module `people` has no preference field yet, add it with its OpenAPI text. Only the public site has the language in the path.
10. Write `packages/format`. Chromium 159 and 160 print Kazakh dates as `2026 M12 28, Mon` and numbers as `1,234,567.5`, while Node 24 is correct. Therefore:
    - generate Kazakh tables for months, weekdays, relative time and numbers from CLDR in Node and commit them;
    - never call the browser `Intl` for `kk`; a lint rule refuses direct `Intl` and `toLocale*` calls outside this package, and date or number arguments inside messages;
    - show the time zone (`Asia/Almaty`, UTC+5) with every deadline.
11. Lists of names are sorted on the server with a Kazakh or Russian collation. The browser never sorts names.
12. Content written by people (task text, criterion, news) needs one language and its code. The page falls back to that language, marks it with a word such as "in Russian" and sets `lang` on the element. All three languages stay required for the course title and the approved syllabus.
13. Load fonts with `latin`, `cyrillic` and `cyrillic-ext`. The client of #63 loads only `latin`. Serve the font files ourselves and keep the licence text.
14. Update CI, `documentation/engineering/commands.md`, the verify skill and `.claude/rules/web.md` to the new paths and commands.

## Done when

- `pnpm -C web install --frozen-lockfile && pnpm -C web lint && pnpm -C web typecheck && pnpm -C web test && pnpm -C web build` passes in a fresh clone. Today there is no workspace, so it fails.
- The Playwright flow of T-018 passes unchanged against the moved application.
- Renaming one field in an OpenAPI file and generating again breaks `typecheck`.
- Removing one key from `kk.json` fails CI. A message without the Russian forms `few` and `many` fails too.
- One golden test for dates, numbers and relative time gives the same `kk`, `ru` and `en` text in Chromium, Firefox and WebKit.
- A test renders `Әлем, ғылым, қала, теңіз, өнер, ұшақ, үй, қаһарман, іс` and finds a glyph for each letter in our own font files.
- A pseudo-language with texts 40 % longer clips nothing on the existing screens at 360 px.
- Changing one token changes the built CSS of all three apps.

## Do not

- No new look, no new screens and no component library here: T-071 and T-072.
- No token, name or answer in browser storage. The session of T-038 stays as it is.
- No machine translation of exam rules or academic terms without review by a native speaker. List such keys as "needs review" in the pull request.
