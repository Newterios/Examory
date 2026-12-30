---
name: improve-search-visibility
description: Make the public pages of Examory easy to find and read for Google, Bing, Copilot, ChatGPT, Claude, Perplexity and other agents, and keep everything behind sign-in out of every index. Use for public pages, metadata, sitemaps, robots rules, structured data and Cloudflare bot settings.
---

# Search and AI visibility

Read `documentation/web/visibility.md`. It separates what is proven from folklore and has the launch checklist.

1. Decide for each address: public or closed. Public pages live on the public host only. The app, API, files, MCP and staging hosts send `X-Robots-Tag: noindex` on every answer and need sign-in. `robots.txt` protects nothing.
2. A public page is finished HTML without JavaScript, has one clear title, a description, one `h1`, a canonical address, `hreflang` for kk, ru and en, a real last-modified date and useful text that answers a question somebody asks.
3. Structured data only for facts visible on the page.
4. Check the live answer, not the code: `curl -A Googlebot`, `curl -A OAI-SearchBot`, `curl -A Claude-SearchBot`, headers, redirects, `robots.txt` after Cloudflare changed it.
5. Tell search engines: sitemap in Search Console and Bing Webmaster Tools, IndexNow after a change.
6. Measure after two to four weeks. Do not invent traffic, ratings or reviews, and do not write pages for machines only.

Sources change often: check a rule at Google Search Central, Bing or the crawler's own documentation before relying on it.
