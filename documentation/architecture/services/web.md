# web: web client

Read this when you want to know what the present web client can do and which services it calls. How to build it is in [architecture.md](../../web/architecture.md).

| | |
|---|---|
| Status | in open pull requests #63 (sign-in), #64 (quiz), #65 (risk review), #66 (states and accessibility), each built on the one before; not on main |
| Owner | Syrym |
| Code | `web`, Next.js 16.5, React 19.3, Tailwind CSS |
| Data | none |

## Pages

| Route | For | Content | From |
|---|---|---|---|
| `/login` | everybody | sign-in form | #63 |
| `/dashboard` | signed-in users | account; quizzes for students; link to the review for staff | #63 to #65 |
| `/quizzes/{quizId}` | student | window, start or resume | #64 |
| `/attempts/{attemptId}` | student | questions, timer, saving, submit, result | #64 |
| `/risks` | teacher | signals with filters | #65 |
| `/risks/{riskId}` | teacher | explanation, evidence, confirm or dismiss | #65 |

There are no pages for courses, assignments, files, grades, notifications or administration.

## Services it calls

The Next.js server passes `/api/*` to the gateway.

| Prefix | Service | Used for |
|---|---|---|
| `/api/auth` | [auth](auth.md) | sign-in, refresh, sign-out, own account |
| `/api/quizzes` | [quizzes](quizzes.md) | list, start, display time, answers, submit |
| `/api/grading` | [grading](grading.md) | signals and review |

The client neither publishes nor consumes events, and it does not call the [event-collector](event-collector.md).

## Session today

The access token is kept in the memory of the page, never in browser storage. The refresh token is an `HttpOnly` cookie of `auth`. The client refreshes 60 s before the token ends and once after a 401.

## Configuration that matters

| Variable | Default | Meaning |
|---|---|---|
| `EXAMORY_GATEWAY_URL` | `http://localhost:8080` | wrong default: 8080 is Kafka UI. Set `http://localhost:8000` |

## Known defects

- The timer is wrong after leaving the attempt and coming back: a browser test of the review against a mock gateway showed 2:00 on the screen with 107 s left on the server.
- The submit dialog counts answers on the screen. An answer that failed to save looks saved.
- Every click is saved at once and the server counts it as a change, which feeds the anomaly model.
- A failed reload after a token refresh removes the running quiz from the screen.
- Clearing the last checkbox gets an error, because the server needs at least one option.
- A network error, a 429 or a 503 during refresh signs the student out. Two tabs that refresh together end the session.
- When a service keeps answering 401, the page refreshes the token and loads its data in an endless loop.
- All requests pass through the Next.js server, so the limits per address in the gateway count all users as one.
- After sign-out the sign-in form stays blocked until the page is reloaded.
- The quiz list shows the first 20 quizzes, oldest first, and ignores the rest.
- Evidence from #42 and #48 is not shown correctly.
- The review pages also have a part for administrators, which the specification does not plan. T-011 removes it.
- Every page has the browser title of the sign-in page; some text and borders miss the contrast target.
- No CI job installs, checks or builds `web`.
- Security findings of the review are not listed here. They are in `documentation/security/private/` (local files, ask Aitbek).

## In the target (planned)

| Part | Rule |
|---|---|
| Session | the Next.js server is the backend for the browser; one `HttpOnly` session cookie, no token in the page, see [ADR-006](../decisions/ADR-006-web-bff.md) |
| Exam client | a separate static bundle that talks to `exam` directly; answers are first stored on the device, then sent; the screen says what is saved where, see [ADR-021](../decisions/ADR-021-exam-continuity.md) |
| Hosts | the application is closed to search engines and never cached; open pages are a separate site, see [ADR-020](../decisions/ADR-020-public-and-app-hosts.md) |
| Languages | Kazakh, Russian and English |
| Grades | publishing needs a passkey over the exact command, see [grade-ledger.md](../../security/grade-ledger.md) |
| Accessibility | WCAG 2.2 AA, checked in CI and by hand |

Design: [design.md](../../web/design.md). Search engines and link previews: [visibility.md](../../web/visibility.md).
