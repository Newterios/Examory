# T-153 Later: LTI, exports, Git submissions, more task types and more channels

Owner: Syrym. Phase: 7. Depends on: T-099, T-103, T-141. Size: L. YouTrack: LMS-200.

## Goal

The product work after the diploma is split into cards that one session each can finish. This card builds nothing itself: its result is the child cards and a recorded answer for each outside condition. Requirements: FR-103, FR-342, FR-407.

## Read

- `documentation/product/ideas.md`
- `documentation/product/agents-and-bots.md` (approval, "Impossible by design")
- `documentation/product/live-coding.md`
- `documentation/product/defence-queue.md`
- `documentation/security/invariants.md`
- `tasks/TEMPLATE.md`

## Do

1. Ask the owner which parts are wanted and in what order. Write one child card per wanted part with the next free number on `tasks/BOARD.md`, phase 7. A part that is not wanted goes to `documentation/product/ideas.md` with the reason. Check versions and the state of each standard again on that day.
2. Card "External tools through LTI 1.3" (Aitbek; needs T-036, T-043). Examory is the platform: login, launch, JWKS, Deep Linking, Names and Roles. A score from a tool is only a proposal that a teacher releases with a normal signed publication. Checks: the 1EdTech reference tool starts, a repeated launch and a wrong audience are refused, an outside score alone leaves the ledger unchanged.
3. Card "Export of question banks as QTI 3.0" (Yerdaulet; needs T-087, T-089). The library `qti3` stays behind an own adapter in a separate worker, because it is young. Checks: choice, order, match, gap and text questions open in a second player, and the archive lists every loss. Answer keys leave only for a teacher with the right to the bank, and the export is audited.
4. Card "Moodle course import" (Yerdaulet; needs T-055, T-066). Read sections, assignments and dates from a course backup into a draft change set (FR-103). Checks: placeholder dates are reported and not imported, everything that was not mapped is listed, a second import changes nothing, user data in the backup is ignored.
5. Card "Git submission as a fixed commit" (Aitbek; needs T-058, T-078, T-091). Read-only access to one repository without a stored personal token. Examory keeps an archive of the chosen commit with its hash and treats it like any upload. Check: a force push after the deadline changes nothing.
6. Card "Language servers for practice" (Aitbek; needs T-092, T-093). jdtls, gopls and clangd run in a session microVM without a network card. An allowlist of LSP methods and a short-lived ticket guard the connection. Checks: completion p95 under 300 ms on the sample tasks (target), and the service refuses an exam task.
7. Card "More code task types" (Yerdaulet; needs T-068, T-092). Interactive program, project with a build file and offline packages, data task, terminal task with a state check outside the VM. Checks: one published sample per type, and the hostile submission set of the judge passes for each. Expected outputs never enter the VM.
8. Card "Teacher functions in the bot" (Aitbek; needs T-062, T-101). Start only with the written answer of the university that staff may use Telegram for work (FR-342). Actions: open the queue, call next, pause. They never store absent, finished or a result, because the defence carries points. No student name appears in a message. A switch turns all of it off within one minute.
9. Card "Aitu messenger channel" (Yerdaulet; needs T-100, T-105). Start when access to the Business Chat API is granted; the owner sends the request. It uses the same templates, consent and delivery states as Telegram. Checks: the common adapter tests pass, and no domain service changed.
10. Card "MCP registry and directory entry" (Aitbek; needs T-095, T-097, T-098). `server.json` with a verified domain, server card, test account with synthetic data. Each tool only reads or only writes and has a title and correct hints. Publishing needs the owner's yes.
11. Card "Native file transfer for AI clients" (Yerdaulet; needs the directory card). Upload targets through the MCP files extension once its version is stable. Checks: file bytes never pass through model text, a wrong file, an expired target and a private network address are refused, and with the extension off the web link still works. The student still hands in on the web page.
12. Card "Group comparison inside the chat" (Syrym; needs T-077, T-098). An MCP App shows the diff and has no approve call. Clients without apps get the same data as text.
13. Card "Public demo with invented data" (Syrym; needs T-135). Own host, database and credentials, reset every night. Checks: the real system refuses an account and a token of the demo, and a scan finds no real person (FR-407). Compare the registrar desk of T-090 with the source plan, and add tables for bulk change and audit log if they are missing. An administrator gets no route to evidence or grades.
14. Card "Long-lived teams" (Aitbek; needs T-060, T-061, T-080). Module `academics` owns the team, `defence` uses it. One draw entry per team and rotation of the speaker. Write the rule for a member who is excused, absent or leaves. Results stay per person. Check: dissolving a team gives nobody a better place.
15. Card "Move the present users of the queue product" (Aitbek; needs T-103). Start with the owner's end date. Current courses finish there under the old deletion rule, then the old address redirects and the old bot connection and secrets are removed. Checks: no student record was copied, an old link opens the right Examory page, one bot token has one webhook.
16. Go through the section "Requirements without a building card" of `documentation/product/ideas.md` with the owner. A wanted one becomes a child card and leaves the list, the others keep their reason.
17. Add the rows to the board with owner, status `later` or `todo` and dependencies.

## Done when

- Each of the fourteen parts in steps 2 to 15 has a card in `tasks/cards/` or a line with a reason in `documentation/product/ideas.md`. This fails today: only this card exists.
- Each requirement of the list in step 16 has a card or a reason with the date of the owner's answer.
- Each child card that touches points, files or tokens has a check that a grade, a signal and an attendance mark cannot be written through it.
- The history entry names the outside conditions (staff messenger rule, Aitu access, end date of the queue product, directory publication) with answer or "open", and the date.
- `node scripts/ai/check.mjs` passes.

## Do not

- No application for access, publication, message to users or change of the running queue product without the owner's yes in the chat.
- No second path to grades: an outside tool, a bot, an import or a code result only proposes.
- Do not write the address or secrets of the queue product into the public repository.
- Do not copy code of other products before their licence is checked.
- Do not start building inside this card.
