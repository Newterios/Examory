# Visibility in search engines and AI tools

Read this when you publish a public page, change a host, or set crawler rules at the edge.

## State

Nothing is public today: main has no web code, and the client in pull requests #63 to #66 is the closed application. Everything below is planned. Decision: [ADR-020](../architecture/decisions/ADR-020-public-and-app-hosts.md). Settings of the edge itself are in [edge.md](../operations/edge.md).

The goal: people, search engines and AI assistants find and read the public site. Nothing from the application, files or integrations is ever found.

## Hosts

| Host | Content | Index | `X-Robots-Tag` | `robots.txt` |
|---|---|---|---|---|
| public site | product, how signals work, research, documentation, public catalogue if the university agrees | yes | none | allows all, names the sitemap |
| app | the LMS with its API | no | `noindex, nofollow` | exists, without `Disallow` |
| MCP, webhooks | interfaces for programs | no | `noindex, nofollow` | the same |
| files | student and course files | no | `noindex, nofollow` | the same |
| admin, staging | staff only, behind sign-in | no | `noindex, nofollow` | the same |

Only the public site is cached at the edge, see [edge.md](../operations/edge.md). Why the application has no `Disallow`: a crawler that may not open a page never sees its `noindex`, and the address can still appear in results ([Google](https://developers.google.com/search/docs/crawling-indexing/block-indexing)). The header is sent with every answer, also with errors and files. The real protection is the sign-in; `noindex` only keeps addresses out of results.

## What a public page needs

1. Complete HTML without JavaScript, status 200, one address, a canonical link.
2. A title and a description of its own, written for a person with a question.
3. Language versions `/kk`, `/ru` and `/en` that link to each other and to themselves with `hreflang`, plus `x-default`. Google [ignores the tags](https://developers.google.com/search/docs/specialty/international/localized-versions) when two pages do not point to each other.
4. An author or team, a date of the last real change, and sources for claims.
5. No student data, no invented numbers, no text that exists only for machines.

One sitemap index, one sitemap per language. `lastmod` changes only when the content changes. Bing [uses `lastmod`](https://blogs.bing.com/webmaster/2025/7/Keeping-Content-Discoverable-with-Sitemaps-in-AI-Powered-Search/) to order its crawling and ignores `changefreq` and `priority`.

## Structured data

JSON-LD that repeats what the page shows.

| Type | Where | Note |
|---|---|---|
| `Organization` | home page | name, logo, repository |
| `BreadcrumbList` | documentation | follows the visible path |
| `Article` | research and news | author and dates |
| `Course` in a list | public catalogue only | the Google result needs at least three courses and is [shown in English only](https://developers.google.com/search/docs/appearance/structured-data/course) |
| FAQ | nowhere for Google | the result type [ended on 7 May 2026](https://developers.google.com/search/updates) |

## Search engines

Search share in Kazakhstan in November 2026: Google 70.42 %, Yandex 27.7 %, Bing 1.35 % ([StatCounter](https://gs.statcounter.com/search-engine-market-share/all/kazakhstan)). So Yandex Webmaster is as necessary as Search Console. Bing Webmaster Tools matters for another reason: it [reports citations](https://blogs.bing.com/webmaster/2026/2/Introducing-AI-Performance-in-Bing-Webmaster-Tools-Public-Preview/) in Copilot answers.

IndexNow tells engines about a changed page. [Bing and Yandex take part](https://www.indexnow.org/searchengines.json), Google does not. The deployment job of the public site compares content hashes, purges changed addresses at the edge and sends one IndexNow request with them (up to [10,000 addresses](https://www.indexnow.org/documentation)). No queue or service is needed for this.

## AI search and agents

| Company | For search | On request of a user | For training |
|---|---|---|---|
| [OpenAI](https://developers.openai.com/api/docs/bots) | OAI-SearchBot | ChatGPT-User | GPTBot |
| [Anthropic](https://support.claude.com/en/articles/8896518-does-anthropic-crawl-data-from-the-web-and-how-can-site-owners-block-the-crawler) | Claude-SearchBot | Claude-User | ClaudeBot |
| [Perplexity](https://docs.perplexity.ai/guides/bots) | PerplexityBot | Perplexity-User | none stated |

All of them may read the public site. Permission for training is a proposal: the project is open source and wants to be known. The owner confirms it before launch. If the answer is no, training is refused in `robots.txt`, see the switches below.

For agents that act for a student or teacher the public site only explains how to connect. The work itself goes through the MCP servers and the documented API, see [agents-and-bots.md](../product/agents-and-bots.md).

## Cloudflare switches for crawlers

All other settings, for example Bot Fight Mode, are in [edge.md](../operations/edge.md).

| Setting | Value | Reason |
|---|---|---|
| AI policy Search, Agent, Training | Allow, all three written in OpenTofu | sources disagree about defaults for new domains, so we do not rely on them |
| Training: Block | never | since 15 September 2026 it [also blocks](https://blog.cloudflare.com/content-independence-day-ai-options/) mixed crawlers such as Googlebot and Bingbot. A refusal uses Disallow |
| Bot Preference Sync | off | with a restrictive policy Cloudflare [puts its own text](https://developers.cloudflare.com/bots/additional-configurations/managed-robots-txt/) in front of our `robots.txt` |
| Markdown for Agents | on for the public host only | gives a page as Markdown to a client that asks for it; [Pro plan or higher](https://developers.cloudflare.com/fundamentals/reference/markdown-for-agents/) |
| `Content-Signal` header | set by our site | without it Markdown for Agents adds a signal that allows training |
| Crawler Hints | off | the deployment job already sends IndexNow |

## Proven and folklore

| Statement | Status |
|---|---|
| Complete HTML, working links, correct status codes and sitemaps help | documented by the search engines |
| `llms.txt` improves Google results | false: [Google ignores it](https://developers.google.com/search/docs/fundamentals/ai-optimization-guide), it neither helps nor harms |
| AI crawlers read `llms.txt` | weak: in May 2026 97 % of about 38,000 such files [had no request](https://ahrefs.com/blog/llmstxt-study/) |
| Special markup or short text blocks for AI answers | Google says neither is required |
| Structured data puts a page into AI answers | Google says it is not required; it can make a page eligible for rich results |
| Good Core Web Vitals raise the position | not checked for this page; we keep the budgets for users |
| Bought or invented mentions help | Google advises against seeking them and blocks spam. We never do it |

`llms.txt` is optional. If a script can create it from the documentation index, it costs nothing and may help a coding agent. Nobody maintains it by hand.

## Launch checklist

- [ ] The domain and the three webmaster accounts belong to the owner, who signs in himself.
- [ ] Every public page returns 200 and complete text with JavaScript switched off.
- [ ] `canonical` and `hreflang` pass a script over all pages.
- [ ] Sitemaps are accepted by Google, Bing and Yandex.
- [ ] The live `robots.txt` equals the file in Git.
- [ ] Requests with the agent names of Googlebot, Bingbot, YandexBot, OAI-SearchBot, Claude-SearchBot and PerplexityBot get 200. This tests our rules; real crawlers also use known addresses.
- [ ] The Rich Results Test shows no error.
- [ ] A crawl of all other hosts finds `noindex` on every answer, including errors, and no edge cache hit for pages or API.
- [ ] No page contains data of a student.
- [ ] Speed is inside the public budgets of [performance.md](../engineering/performance.md).

Once a month: search each closed host with `site:`, read the webmaster reports, fix pages with errors. Target: 90 % of submitted pages indexed in Google and Bing 60 days after launch.
