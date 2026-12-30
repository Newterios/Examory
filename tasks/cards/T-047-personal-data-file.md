# T-047 Questions to the university and rules for personal data are ready before real data is used

Owner: Syrym. Phase: 1. Depends on: T-003. Size: M. YouTrack: LMS-96.

## Goal

Before any real person's data enters Examory, one file says what is stored, why, where, who reads it and when it ends. The texts for students and staff exist in three languages, the questions for the lawyer and the university are ready for the owner to send, and a switch in the code keeps real data out until the answers are recorded. Requirements: FR-409.

## Read

- `documentation/security/privacy.md`
- `documentation/architecture/decisions/ADR-003-data-in-kazakhstan.md`
- `docs/02_requirements/technical_specification.md` (section 6)
- `documentation/product/excused-absence.md`
- `documentation/operations/edge.md` (open questions)
- `services/auth/internal/app/admin.go`

## Do

1. Create `docs/02_requirements/privacy/register.yaml`. One entry per kind of data and service: fields, class from `privacy.md`, purpose, legal ground (`open` when unknown), who reads it, store, country, transfer, retention, how it is deleted, source in the code. Take the tables and event schemas as the source, also planned services with the mark `planned`.
2. Cover every channel and copy: PostgreSQL databases, Kafka topics, object storage, Valkey, MongoDB and later ClickHouse, logs, backups, the web client, Cloudflare, Telegram, e-mail, web push, AI clients through MCP, Modal, GitHub and the AI coding tools of the team.
3. A test in CI compares the register with the migrations and event schemas: a table or a topic without an entry is red. Store names only, no example data.
4. Mark the points where today's contract breaks the retention table: `lms.exams` keeps agent signals 90 days and the specification allows 7; `lms.quizzes` and `ai.risk` keep 365 days and the specification allows 180 days after the course; the grade ledger has no deletion.
5. Texts in `docs/02_requirements/privacy/{kk,ru,en}/`: privacy notice, general consent to the use of personal data (FR-66), consent for certificate upload, consent for Telegram, consent for an own AI client, consent for use in research, notice about AI and signals, notice before a quiz (what is recorded and what is no violation), objection form, answer to an objection. Short sentences, one purpose per consent, refusing closes no course. Each file has a version and a date and says "draft, not reviewed by a lawyer". A Kazakh speaker reads the Kazakh texts; until then the file says so.
6. The notice about AI says: signals are not calibrated yet (T-115), a person decides, no grade changes by a signal, how to object, and the answer within three working days (Law 94-V, Article 19-1).
7. Questions in `docs/02_requirements/privacy/questions.md`, one page for the university and one for the lawyer. Each has the reason, our proposal and what waits for the answer:
   - operator, legal ground, size level, notice to the authority, responsible person;
   - does a proxy that decrypts traffic abroad count as transfer, and may certificates ever pass it;
   - Health Code Article 273: consent for linking a certificate with other data;
   - retention of grades and orders; is it enough for the ledger to delete the link to the person;
   - encryption standard ST RK 1073-2007 and the planned encryption;
   - staff use of Telegram and foreign AI clients under the decree on information security (decree 1046 of 25 November 2026);
   - does the QazTech moratorium cover the university;
   - students under 18;
   - risk level under the AI law; official record of grades during a pilot;
   - who issues an excuse order and who is the second person for a grade correction.
8. Do not state a legal conclusion as a fact. Give article and address of the source, and the day it was read.
9. Switch `EXAMORY_DATA_MODE` in `services/platform/config`: `synthetic` (default) or `real`. In `synthetic` accounts can be created or imported only with addresses of reserved domains (`example.com`, `example.org`, `.test`, `.example`, `.local`), file imports of people are refused for other domains, certificate upload is closed, messages go only to a local catcher or test bot, and every page shows "Test system, invented data".
10. `real` starts only when `docs/02_requirements/privacy/approvals.yaml` has an answer with date and role for each required question. A service that finds a gap stops at start and names it. The file holds no names of people.
11. The bootstrap administrator uses `admin@examory.local`; keep this working.
12. Give the owner a short list: what to send, to whom by role, what each answer unblocks. The agent sends nothing.

## Done when

- Creating an account with an address outside the reserved domains in mode `synthetic` answers 422 `real_data_disabled`. Today any address is accepted.
- `EXAMORY_DATA_MODE=real` with one missing approval stops every service at start with the name of the missing answer.
- CI is red for a new table or topic without a register entry, shown with a fixture.
- Every entry has a purpose, reader, store, country, retention and way of deletion, or the word `open` with a question number.
- All texts exist in kk, ru and en with version and status line, and a script finds no missing language.
- `questions.md` contains each item of step 7, and the owner has the list to send.

## Do not

- No message to the university, a lawyer or an authority; the owner sends it.
- No real person, screenshot, certificate or address in any file.
- No deletion jobs (T-138) and no consent screens (T-059, T-102, T-122).
- Do not change the approved specification without the owner's yes.
