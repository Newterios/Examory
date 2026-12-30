---
paths:
  - "web/**"
---

# Web client

- Next.js in this project is newer than most training data. Read the matching guide in `web/node_modules/next/dist/docs/` before using a framework API, and `web/AGENTS.md`.
- Design direction, tokens and the marks of generic design to avoid: `documentation/web/design.md`. People see names, never UUIDs, requirement numbers or service names.
- The server decides time, access and state. The client shows them. A countdown is recalculated from a fresh server answer, never from the first load or the computer clock.
- An answer is safe only after the server confirmed it. Show unsaved state, retry with the same idempotency key, and never let a background error remove a running quiz or a half-written review from the screen.
- API functions take the fetcher as an argument and map the problem `code` to a text for people (`src/lib/*/api.ts`). Keep `If-Match` on reviews and one idempotency key per action.
- Tokens stay out of `localStorage`, URLs and logs. Only a 401 from the refresh call ends a session.
- Every screen has loading, empty, error, stale and no-access states, a title of its own, works at 360 px, at 200 % zoom and with the keyboard only. Status is never colour alone. Dates show the time zone.
- Texts live in message files for Kazakh, Russian and English. Fonts cover Cyrillic with the Kazakh letters.
- Before the work is called finished: lint, types, tests, build, and a look at the real page in a browser at phone and desktop width.
- For a new or changed screen use the design-web-screen skill.
