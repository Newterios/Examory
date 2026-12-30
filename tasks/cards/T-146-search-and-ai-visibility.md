# T-146 Search engines and AI agents find and read the public pages

Owner: Syrym. Phase: 6. Depends on: T-135. Size: M. YouTrack: LMS-192.

## Goal

Google, Yandex, Bing and AI assistants can read every public page in three languages, and no page of the application, files or tools appears in any index. Requirements: FR-398, FR-401, FR-410.

## Read

- `documentation/web/visibility.md` (rules, crawlers, switches, launch checklist)
- `.agents/skills/improve-search-visibility/SKILL.md`
- `documentation/operations/edge.md` (cache and bot settings)
- `documentation/engineering/performance.md` (public budgets)
- `documentation/architecture/decisions/ADR-020-public-and-app-hosts.md`

## Do

1. Generate at build time: canonical link, `hreflang` for `kk`, `ru`, `en` and `x-default` in both directions, own title and description, Open Graph. A script checks that every pair of language pages points back.
2. One sitemap index and one sitemap per language. `lastmod` comes from a content hash and changes only when the text changes, not with each build.
3. Structured data that repeats visible content: `Organization` on the home page, `BreadcrumbList` in the docs, `Article` for research and news. `Course` only for a public catalogue that the university approved. No FAQ type.
4. Markdown version of each documentation page under a stable address, linked from the page. `llms.txt` only if the build creates it from the same index. The page of facts says that Google ignores it.
5. `robots.txt` of the public host allows all named crawlers and names the sitemap. Search, agent and training values are written in the edge code of T-134. Training is a proposal, so ask the owner before launch. A no becomes a refusal in `robots.txt`, never the edge block, because that block also stops mixed crawlers such as Googlebot.
6. All other hosts send `X-Robots-Tag: noindex, nofollow` on every answer, also on errors and files. They have a `robots.txt` without `Disallow`, because a blocked crawler never reads the tag.
7. Deployment job: compare content hashes with the last release, purge only changed addresses, send one IndexNow request with them. A removed page answers 410 and leaves the sitemap. If the purge fails, the job fails and can be repeated without harm.
8. Budgets in CI with Lighthouse CI and a size check: HTML 30 KB, CSS 25 KB, JavaScript 90 KB, fonts before the first text 45 KB, main image 100 KB, all compressed and all targets.
9. Real timings: the web-vitals library sends LCP, INP and CLS with route template, language and device class to our own endpoint. No user, address or full URL is stored. Show p75 per page type on a dashboard of T-133. The library counts against the JavaScript budget.
10. Fetch key pages with the agent names of Googlebot, Bingbot, YandexBot, OAI-SearchBot, Claude-SearchBot and PerplexityBot and store status and headers. This tests only our rules, because real crawlers also come from known addresses.
11. Prepare for the owner: steps for Search Console, Bing Webmaster Tools and Yandex Webmaster with the verification record as edge code. The owner opens the accounts and signs in.
12. Write a monthly check list with owner: `site:` search for each closed host, webmaster reports, broken links, dates of the crawler table.

## Done when

- A script over the build finds for each page: status 200, one canonical, complete language links, valid structured data, a Markdown version. This fails today: there is no public page.
- A crawl of app, files, mcp, hooks, admin and staging finds `noindex` on every answer, also on 404 and 500.
- A pull request that adds 50 KB of JavaScript to a public page fails.
- A deployment without text changes sends no IndexNow address and changes no `lastmod`.
- The live `robots.txt` equals the file in Git (checked after each deployment).
- A stored timing record has no user, address or full URL.
- The three webmaster tools accept the sitemaps, or the card says that the accounts are not open yet and this check did not run.

## Do not

- Do not open accounts, publish pages or send IndexNow for a real domain without the owner's yes.
- Do not buy links, invent reviews or write pages only for machines.
- Do not serve other content to a crawler than to a person.
- Do not add a queue or a service for purge and IndexNow.
- Do not promise positions in results. The indexed share after 60 days is a target.
