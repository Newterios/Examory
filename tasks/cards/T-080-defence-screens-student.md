# T-080 A student chooses defence days, sees the place and can check the draw

Owner: Syrym. Phase: 3. Depends on: T-061, T-062, T-074. Size: L. YouTrack: LMS-130.

## Goal

From the assignment page a student ranks defence days, sees the result of the draw, the own number and the expected time, and can change, swap or rebook by the rules. Anybody can repeat the draw in the browser. Office hours are booked the same way. Requirements: FR-165 to FR-181, FR-187 to FR-194.

## Read

- `documentation/product/defence-queue.md`
- `documentation/architecture/decisions/ADR-016-fair-defence-draw.md`
- `documentation/product/excused-absence.md` (part "What an order does")
- `documentation/web/design.md`
- `documentation/web/references.md` (rows Defence queue, Rebooking)

## Do

1. Section "Defence" on the assignment page and page `/assignments/{id}/defence`: mode, points, allowed days with room and places, closing time of sign-up, draw time, own state. With mode `none` there is no section.
2. Ranking: choose days and order them with buttons "up" and "down", by keyboard and by touch. Dragging is an extra. Save the whole ordered list with one request and an idempotency key. The list can be changed or withdrawn until closing.
3. Say in words: "The time of signing up does not matter" and "A second choice does not reduce the chance of the first". Show the switch "move me to a higher choice when a place opens there".
4. States with own text: sign-up opens on a date, collecting, closed and waiting for the draw, placed, on the waiting list, free places, no draw ("the teacher calls students in person"), called, defending, done, absent, released. A late draw shows "the draw is waiting for the public random value" and no guess.
5. After closing, show the receipt: hash of the entry list, own pseudonym and time. Let the student save it.
6. Ticket for a placed student: number, people ahead, expected time as a range, room and start of the lesson. It updates through the stream of T-073 without delay and shows the time of the data. Offline it stays readable with "last update 14:05".
7. After the draw: take a free place when nobody waits, also on the same day until the lesson starts. Give a place back until the guard time, with a short undo. Ask for and accept a swap; it needs both consents. A person moved to the end cannot get an earlier number.
8. Team: invite members, accept an invitation, see who has not confirmed. Only confirmed people count.
9. Rebooking: after an order, a moved lesson or a decision of the teacher show the right, its cause ("excused by order", "lesson moved"), until when it is valid, and the make-up places first. If there is no place, say that the right stays open and who was told.
10. Office hours use the same windows: list of times of a teacher, book, cancel, notice when cancelled.
11. Add the kinds `defence` and `office_hours` to the agenda registry of T-074 and to the calendar feed, with stable ids and cancellations. The feed gets no number and no outcome.
12. Board `/defence/sessions/{id}/board` for members of the groups of the session. Classroom mode shows numbers and states only, no names, with type large enough for 8 m at 1080p (target).
13. Check page `/defence/rounds/{id}/check`: load the public record (seed, seed hash, entries hash, entry list with pseudonyms, drand round, result). In a Web Worker recompute the hashes with Web Crypto, verify the BLS signature of the round with `@noble/curves`, repeat the order and the places, and compare. The student can paste the saved receipt. Offer the record and the Python check of T-060 for download.
14. State the limit on the check page: without a saved receipt or a notary record the closing time is only the word of the server.
15. Load the signature library only on this page.

## Done when

- A Playwright test with three students ranks days by keyboard, runs the draw with a test round, shows three different places, gives one back and shows the waiting student moved up. Today no screen exists.
- The TypeScript check gives the same result as Go and Python on all golden vectors of T-060. A changed entry, seed, round value and result are each reported as invalid, with the step that failed.
- The page never shows "valid" because a server field says so. A test changes that field and the verdict stays the same.
- A teacher's call of the next number appears on the ticket within 1 second on a local stack.
- A student outside the groups of the session gets 404 for the board and receives no live event of it. The public draw record holds pseudonyms only.
- A released place and a rebooking right of another student show no reason on the board.
- Swap with one consent changes nothing. Two parallel requests for the last free place give one place and one clear text.
- The booked defence appears in the agenda and the feed. After cancellation it is marked as cancelled in both.
- axe, keyboard-only, 360 px and 200 % zoom checks pass in `kk`, `ru` and `en`.

## Do not

- No control that asks for or assigns a number, also not for the teacher.
- No points, grade, comment of the examiner or risk signal on these screens.
- No countdown that makes students hurry to sign up before the draw.
- No Telegram Mini App here: T-103.
