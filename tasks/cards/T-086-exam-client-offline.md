# T-086 A student loses the network during an exam and loses no answer

Owner: Syrym. Phase: 3. Depends on: T-049, T-072. Size: L. YouTrack: LMS-135.

## Goal

A student takes an exam in a small static client that keeps every answer on the device until the server confirms it. The student always sees what is saved where, and can check the computer in a practice attempt before the day. Requirements: FR-263, FR-264, FR-267.

## Read

- `documentation/product/exams.md`
- `documentation/web/architecture.md` (section "Exam client")
- `documentation/architecture/decisions/ADR-021-exam-continuity.md`
- `documentation/security/exam-integrity.md`
- `documentation/engineering/performance.md`
- `docs/03_architecture/events.md` (events `client.focus_lost`, `client.tab_switched`, `client.paste`)

## Do

1. Fill `web/apps/exam`, the Vite and React skeleton from T-070, served from its own container under `/exam/`, without a router library. Take over what is right in `QuizRunner.tsx` of the application (from #64, in `components/quizzes/`) and its tests. It uses only the `v2` attempt routes of service `exam` from T-048 and T-049; read their OpenAPI file for exact names.
2. Before the start: download the encrypted paper at a random moment inside the preparation window, keep it in IndexedDB, show "ready". At the start by the server clock ask for the key of this attempt. A refused old paper version is replaced.
3. Answer log in IndexedDB (`idb`, transaction durability `strict`). One entry: `op_id`, writer lease from the server, sequence number inside the lease, kind (`shown`, `answer`, `clear`, `flag`), question id, value, client time. Encrypt entries with AES-GCM and the per-attempt key that the server delivers. Ask for persistent storage and check the free quota.
4. An answer enters the log 800 ms after the last change, and at once on question change, submit or page hide. Clearing the last checkbox is the operation `clear`, not an error.
5. Send numbered batches. On an error wait with growing delay and a random part, obey `Retry-After`, and send again with the same numbers. An answer that is HTML (a challenge page of the edge) or has no valid receipt counts as "not saved". Every operation ends as `accepted`, `late` or `refused`.
6. Show per question and in the header: "saved on this device", "saved on the server", "not saved" with the reason, and "offline since". The check page lists every question by its state on the server. Submit waits for the log; if operations are missing it names the questions and offers a second step "submit without them".
7. One tab writes, chosen with Web Locks; other tabs are read-only with a button to take over. In a supervised exam a new computer shows "waiting for the invigilator" until staff confirm it. On a new computer the server gives a new lease, the old device becomes read-only and its unsent entries are kept for the teacher.
8. Clock: every answer of the server carries the time left. Ask again after sleep, focus, reconnect and time changes by staff. Never compute a deadline from the device clock.
9. Shared computer: delete log, paper and key after the server confirms the final state of all entries, or after a fixed expiry. Sign-out with unsent entries first offers "send now" or "keep encrypted until" with a date. Say on the screen that a restarted browser needs the network to go on.
10. Campus path: read a list of API addresses from the configuration. After repeated failures of the first one try the next with the same attempt token, and show which one is used. Under a second host name the stored log of the first is not readable; say so in the text. The host itself is T-143.
11. Client events: after the student has read the notice, send `client.focus_lost`, `client.tab_switched` and `client.paste` to `POST /api/event-collector/v1/events`: duration or number of characters, never the pasted text. They are best effort, use their own queue and never delay an answer. The notice lists exactly these events and says what is no violation.
12. Practice attempt and device check: storage, quota, private window, clock difference, network, both API addresses. It runs on a quiz without marks and tells the student what to fix.
13. Content policy: `script-src 'self'`, `require-trusted-types-for 'script'`. With `trusted-types 'none'` a service worker cannot be registered (checked on 28 December 2026 in Chromium 159 and 160), so allow one policy that returns only the fixed worker address. The service worker stores the program files only, never questions.

## Done when

- A Playwright test answers 10 questions, goes offline for 5 minutes at question 4, reloads once, reconnects and submits. The server holds all 10 answers. It fails today: the client in #64 keeps no answer on the device.
- Tests pass for: two tabs, takeover on a second browser profile with unsent answers on the first, 429, 500, an HTML answer with status 200, laptop sleep, device clock 31 minutes ahead and 10 minutes behind, time added by staff.
- The three states are true at every step: the test compares the screen with the server after each fault.
- A keyboard run and a mouse run with the same answers give the same `answers_changed`.
- After the confirmed end and after sign-out another profile user finds no readable question or answer in IndexedDB, Cache Storage or the back-forward cache.
- 30 attempts that were offline for 5 minutes and reconnect together carry the buffered mark from T-049, and the event stream shows it.
- Client events arrive after consent, none before it, and answers are saved with the event collector stopped.
- The bundle without the code editor is at most 110 KB of compressed JavaScript, and the policy test reports no violation.

## Do not

- No hash chain over the log and no hint for teachers about gaps. A lost connection is never a risk signal.
- No Background Sync as the basis; Firefox and Safari do not have it.
- Do not put the exam path through the Next.js server.
- The random nightly fault suite is T-147, new question types are T-088, monitoring screens are T-123.
