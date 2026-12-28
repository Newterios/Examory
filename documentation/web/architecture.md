# Web architecture

Read this when you build or change a screen, the session, the exam client or the way pages are delivered.

Related pages: [design.md](design.md) for the look, [visibility.md](visibility.md) for search engines, [performance.md](../engineering/performance.md) for all budgets, [exams.md](../product/exams.md) for exam rules.

## Today

There is no web code on main. Main has only prototypes in `docs/04_uml/prototypes/`. The client is in four open pull requests that build on each other and need the services of #31.

| Pull request | Adds |
|---|---|
| #63 | Next.js 16.5.3 project, sign-in, token refresh, small dashboard |
| #64 | list of quizzes, start card, timed quiz, saving, submit |
| #65 | list of risk signals and the review page with a required reason |
| #66 | skip link, stale-data banner, axe checks, accessibility checklist |

- Routes: `/login`, `/dashboard`, `/quizzes/[quizId]`, `/attempts/[attemptId]`, `/risks`, `/risks/[riskId]`.
- The review of 28 December 2026 ran the unit tests at the head of #66: all 69 passed. The pull requests do not record a run against the real services.
- The same review found errors in the countdown, in saving, and in sessions with several tabs. They are fixed before the merge, see [pull-requests.md](../state/pull-requests.md).
- Every screen is a client component, so the page loads scripts, refreshes the token and only then asks for data.
- Missing: CI job, container image, security headers for pages, shared shell, Kazakh and Russian texts, and screens for courses, assignments, files, grades and administration.

## Target

Everything below is planned.

```mermaid
flowchart LR
  V[Visitor] --> P[public-site<br/>static pages]
  U[Signed-in user] --> G[Gateway]
  G -->|normal screens| W[web<br/>Next.js server and BFF]
  G -->|exam files| X[Exam client<br/>static bundle]
  G -->|answers, attempt token| E[exam]
  W --> S[(Session store)]
  W --> K[identity<br/>Keycloak]
  W --> C[core, exam, gradebook,<br/>files, analytics-api]
```

| Part | Audience | Rendering | Cache | Search engines |
|---|---|---|---|---|
| `public-site` | everybody | static HTML made at build time | at the edge | indexed |
| `web`, normal screens | signed-in users | on the server for every request | never | `noindex` |
| Exam client under `/exam/` | students in an attempt | static bundle, data through the API | files with a hash only | `noindex` |

The public site and the application are separate deployments because they need opposite cache and security rules ([ADR-020](../architecture/decisions/ADR-020-public-and-app-hosts.md)). They share packages for tokens, components, formats, messages and API types in one pnpm workspace.

## Backend for the browser

Decision: [ADR-006](../architecture/decisions/ADR-006-web-bff.md). The Next.js server is the only backend a normal screen talks to. The exam client is the one exception, see below.

1. The browser holds one opaque cookie: name prefix `__Host-Http-`, `Secure`, `HttpOnly`, `SameSite=Strict`, `Path=/`. This follows [RFC 10017](https://www.rfc-editor.org/info/rfc10017), which recommends server-side sessions only for small systems; [ADR-006](../architecture/decisions/ADR-006-web-bff.md) says why we accept that.
2. Tokens stay on the server. No script in the page can read one. Several tabs share one session, and sign-out ends it for all of them.
3. A changing request needs the cookie, a same-origin `Origin` header and a CSRF header.
4. The BFF calls each service with the identity of the user. The service checks the rights; the BFF never decides them.
5. The BFF joins names to ids for a screen. It returns a name only when the owner service allows this user to see it.
6. The gateway sees the client address first and passes it on. Services accept that header only from known peers. Limits for signed-in users count the user, because a campus shares one address.
7. Publishing grades needs a passkey signature over the exact command. A session alone is never enough, see [grade-ledger.md](../security/grade-ledger.md).

Server Actions, the image optimizer and Cache Components stay off in `web`. Today `next.config.ts` in #63 turns Cache Components on, which has to change. The strict content policy uses a nonce for each request, and [Next.js documents](https://nextjs.org/docs/app/guides/content-security-policy) that a nonce does not work with partial prerendering. A signed-in response carries `Cache-Control: private, no-store`.

## Exam client

A static React bundle built with Vite and served from its own small container. It contains the question screens, the check page and the save queue. Reasons: it stays open when the web server restarts, it loads less code, and it runs under a stricter script policy. In a local measurement of 28 December 2026 a minimal React page needed 67 KB of gzip JavaScript and a bare Next.js page 136 KB. If the team does not want a second build, the same code runs inside the Next.js application and loses the first advantage.

```mermaid
flowchart LR
  A[Answer changes] --> B[Local queue<br/>IndexedDB]
  B --> C{Online?}
  C -->|no| B
  C -->|yes| D[exam service]
  D -->|confirmed| E[Shown as saved]
  D -->|refused| F[Question and reason shown]
```

- The student signs in through `web`. At preparation the `exam` service gives a token that opens one attempt and nothing else. The page cannot read it: it travels in its own `HttpOnly` cookie limited to the exam path (proposed form).
- Loading the paper, saving and submitting go from the gateway straight to `exam`. They continue while `web`, `core` or `identity` restarts.
- The server clock decides. The client shows the remaining time from the last server answer and asks again after sleep, focus or reconnect.
- An answer enters the queue 800 ms after the last change (proposed value), and at once on question change, submit or page hide. This stops arrow keys from counting as changed answers. It changes a counting convention, so `events.md` (section 5) asks for a new version of `quiz.answered`, and consumers support the old one for 30 days.
- Every queued operation has a number. Sending the same batch twice gives the same result.
- Submit waits for the queue. When an operation is missing, the page names the question.
- One tab writes, chosen with Web Locks. On another computer the server hands the writing right over, and the first device becomes read-only. The queue is encrypted with a key that the server gives for this attempt, and is deleted after the final state.
- A connection gap is shown to the teacher as a fact. It is never a risk signal.
- Preparation before the start and the campus path are in [ADR-021](../architecture/decisions/ADR-021-exam-continuity.md).

## Data layer

| Need | Choice | Rule |
|---|---|---|
| API types | generated from the OpenAPI file of each service (`openapi-typescript`, `openapi-fetch`) | no type written by hand; a renamed field breaks the build |
| First data of a screen | server components through the BFF | no chain of requests in the browser |
| Later data | TanStack Query | a failed background request never removes a quiz, form or comment from the screen |
| Filters and tabs | the URL | a teacher can send a link to a view |
| Other state | React state | no global store |
| Live changes | Server-Sent Events, one stream per browser, heartbeat every 25 s | a message says what changed; the client reads the data again; no grades in the stream |
| Conflicts | `If-Match` and one idempotency key per action | the second editor sees the conflict |
| Errors | RFC 9457 problem with a stable `code` | the code maps to a text in three languages; a support id is shown |

The heartbeat is needed because [Cloudflare closes](https://developers.cloudflare.com/fundamentals/reference/connection-limits/) an origin response that is silent for 125 s.

Libraries: React Aria Components (behaviour without a look), Tailwind reading only our tokens, TanStack Table and Virtual for the gradebook, CodeMirror 6 for code, pdf.js for documents, Observable Plot for charts. The analysis document on main names Chart.js; it changes together with the `docs/` task. Editor, viewer, charts and map load only on screens that use them.

## Languages

- Kazakh, Russian and English through next-intl. Texts live in message files. A missing key fails CI.
- Public pages have the language in the path: `/kk`, `/ru`, `/en`. In the application it is a user setting stored on the server.
- The `lang` attribute of the page always matches the language shown.
- Kazakh dates come from our own format package. In a local test Chromium 159 and 160 listed `kk` as supported and printed `2026 M12 28, Mon`. Lists of names are sorted on the server with a Kazakh collation.
- React Aria has built-in strings for Russian and none for Kazakh, so we supply them. Whether its public API allows this is not checked yet.
- Every deadline shows its time zone (NFR-15). Kazakhstan has one zone, UTC+5, since 1 March 2024 ([tz database](https://data.iana.org/time-zones/tzdb/NEWS)).
- A native speaker reviews Kazakh exam rules and academic terms before they are published.

## Accessibility

Target: WCAG 2.2 level AA. Requirements NFR-14 and NFR-15 ask for keyboard use, visible focus, labels, text for charts, status without colour alone, 200 % zoom, 360 px and 1440 px.

- Every route has its own title, one main landmark and a skip link. After a question change the focus moves to the new question.
- Every drag action also works with buttons and keys.
- A keyboard user and a mouse user who give the same answers produce the same number of answer changes. A test checks this.
- The report states exactly which checks ran, by whom and when.

## Tests

| Level | Tool | Checks |
|---|---|---|
| logic | Vitest | mapping of errors, queue, formats |
| flow | Playwright with axe on the real stack | student and teacher path in kk, ru and en |
| faults | Playwright with a fixed seed | offline, 429, 500, closed tab, sleep, changed clock |
| access and cache | two users, same URLs in parallel | no answer contains data of the other user |
| content policy | Playwright reads violation reports | zero violations on every route |
| look | screenshots at 360 px and 1440 px | changes are seen before the merge |
| size and speed | size-limit, Lighthouse CI | budgets in [performance.md](../engineering/performance.md) |

Dependencies: exact versions, installation without lifecycle scripts, a waiting time of 7 days for new versions except security fixes, and an advisory check in CI. GitHub listed [51 advisories for Next.js](https://github.com/advisories?query=ecosystem%3Anpm+next) in 2026 when checked on 28 December.
