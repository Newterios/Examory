# T-061 Students rank defence days and a verifiable draw gives the places

Owner: Aitbek. Phase: 2. Depends on: T-060. Size: L. YouTrack: LMS-111.

## Goal

A student ranks the days that suit, and the time of signing up does not matter. One public draw gives the order, anybody can repeat it, and free places stay open until the lesson starts.

## Read

- `documentation/product/defence-queue.md`, sections "Sign-up and draw" and "States of an entry"
- `documentation/architecture/decisions/ADR-016-fair-defence-draw.md`
- `documentation/architecture/decisions/ADR-018-jobs-and-long-processes.md`
- `documentation/architecture/decisions/ADR-022-notary.md`

## Do

1. Work in `services/core/internal/defence`. Requirements: FR-167 to FR-178 in `documentation/product/requirements/defence.md`.
2. Tables: `entry` (round, assignment, holder, ordered session ids, session, place, state, floor, attempt number, source), `entry_event`, `draw_record`. States: `requested`, `waitlisted`, `placed`, `called`, `defending`, `absent`, `done`, `withdrawn`, `expired`, `released`.
3. Define two predicates in one place and enforce them with partial unique indexes:
   - holds a number: `placed`, `called`, `defending`, `done`, `absent`;
   - has an open claim: `requested`, `waitlisted`, `placed`, `called`, `defending`; one per student and assignment.
   Test every pair of states. A finished defence keeps its number, and a closed `absent` does not block a later right.
4. Endpoints under `/api/defence/v1`: `PUT /rounds/{id}/my-entry` with the ordered days, `DELETE` of it, `POST /sessions/{id}/entries` for a free place, `DELETE /entries/{id}`, swap offer and accept, `GET /rounds/{id}/draw`. The person is always the subject of the token. Foreign ids answer 404. Commands need `Idempotency-Key`.
5. Publish the hash of the secret seed before sign-up opens. At closing publish the hash of the entry list and give it to every entrant as a receipt with the own pseudonym. Send the same hash to the notary (T-136) through a port that stores it until the notary exists. The check page states the limit: without a receipt or a notary record the closing time is only the word of the server.
6. Close and draw with River jobs. Bind the round to the first drand value at or after the draw time, wait for it, check the signature, compute the order, assign places and store the record in one transaction. No network call runs inside a transaction. Two replicas must produce one draw.
7. Allocation: go through the order; each entry gets its highest ranked day with a free place. An entry without a place waits. An entry on a lower choice stays on the waiting list of its higher choices and moves when a place opens, unless the student turned this off.
8. A freed place goes to the waiting list in draw order. Only when nobody waits is it first come, first served, with a limit per user. A place that was given back is held a few minutes for an undo. Free places can be taken until the lesson starts, so a student can sign up on the same day.
9. The database clock decides every limit. A late job can never open or close anything.
10. No random value: retry; accept one valid signed answer; let an administrator upload the signed value, which cannot be forged. Never fall back to the seed. Two hours before the lesson mark the round "no draw", write it to the journal, and let the teacher call students in person. A cancel request during the draw is accepted and applied after it.
11. A person who was moved to the end has a floor. Swap, promotion, team or a new entry never gives an earlier number.
12. Do not offer a wished number, and do not tell students that one way of ranking is the best strategy.
13. Publish `defence.round_drawn` and `defence.entry_changed` on `lms.defences`, key assignment id. The public record holds pseudonyms only. Answers never carry a reason why a place became free.
14. Write a short text that explains the draw and how to object. Whether it fits article 19-1 of the personal data law is a question for the lawyer in the file of T-047.

## Done when

- 200 entrants for 25 places give 25 different numbers and 175 waiting entries, with 3 replicas, retries and a restart during the commit, in 100 runs. It fails today, because no sign-up exists.
- The same entries with permuted sign-up times give the same result.
- `scripts/defence/verify_draw.py` repeats the draw from the public record; one changed entry, seed or value fails.
- With all relays blocked nothing is drawn; a valid uploaded value finishes the draw; a forged one is refused; after the limit the round shows "no draw".
- A place freed after the draw goes to the first waiting entry, also when another student asks for it earlier.
- A student changes the ranking three times and only the last version takes part; after closing the change is refused.
- A test calls every route as teacher, administrator, MCP, CLI and bot, and no call changes a number.
- Property test: no free place remains that a waiting student ranked.

## Do not

- No live queue, teams, outcomes or rebooking rights: T-062. No screens: T-080. No Telegram: T-103.
- No penalties, behaviour flags or browser checks.
- Do not present the draw as proof against an operator who has no outside witness.
