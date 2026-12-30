# Personal data and law

Read this when you store, show, send, log, export or delete anything about a person, or when somebody asks whether real student data may be used.

Real student data may not be used yet. The specification (section 6.1) asks the university to settle purposes, access, consent, storage and requests first. Until then all data is invented. This page is how the team understands the law. It is no legal opinion; open points for a lawyer are at the end.

## Classes of data

| Class | Examples | Who may read | Where it may be |
|---|---|---|---|
| Public | public pages, documentation, published course catalogue | everybody | anywhere |
| Course | lecture files, timetable, task texts without people | members of the course | Kazakhstan; a copy abroad after the teacher marks it free of personal data |
| Personal | name, e-mail, group, work, answers, grades, attendance, logs with a user id | the person and the roles in [access.md](access.md) | Kazakhstan |
| Sensitive | certificates and reasons of absence, risk signals and evidence, webcam and agent recordings, accommodations | the few people who decide | Kazakhstan, separate store and key, every opening recorded |

A new field gets its class before the code is written. If a file mixes classes, the strictest one counts. The law knows only "public" and "restricted access"; our classes Personal and Sensitive are both restricted access.

What the present code already does, all in open pull requests: `lms.users` events carry no names or e-mail, logs hide secrets, passwords are stored with Argon2id (#31), paste events carry a character count and no text (#49). One exception remains: `risk.reviewed` contains the teacher's free-text comment.

## Law of Kazakhstan

Read on 28 December 2026 in the official text on old.adilet.zan.kz. "Operator" is the organisation responsible for the data; the university is expected to be it.

| Source | What it asks | What Examory does (planned unless marked) |
|---|---|---|
| [Law 94-V](https://old.adilet.zan.kz/rus/docs/Z1300000094), articles 7 and 8 | consent, or a case named by law; the consent names the operator, the data, the period, transfer to others and abroad. After a withdrawal, processing ends within 15 working days, or the person gets a reasoned refusal, for example when a law requires the data | versioned consent text, record with time and version, withdrawal in the profile |
| article 12 | collect only what the task needs; storage in Kazakhstan; keep until the purpose is reached | [ADR-003](../architecture/decisions/ADR-003-data-in-kazakhstan.md), storage periods below |
| article 16 | transfer to a country without adequate protection needs consent or another listed ground | table "What may leave" |
| article 17 | data passed on for research is made anonymous | converter for exported quiz logs in #46, needs fixes |
| article 19-1 | no automatic processing that creates, changes or ends rights, except with consent or where a law allows it; the person may object and gets an answer in 3 working days | a person decides on grades, signals, excuses and admission; objection form with a time limit |
| article 25 | list of data, policy, a responsible person; notice of a breach within one working day after it is found; correction within one working day | runbook, contact on the site, export and correction in the profile |
| articles 10-1 and 25-1 | notice to the authority before processing starts, except for small (up to 10,000 people) and medium operators (up to 500,000). Restricted data raises the size by one level | the university determines its level |
| Protection rules, [order 534 of 3 September 2026](https://old.adilet.zan.kz/rus/docs/V2600039823) | for a medium operator: access by role, multi-factor sign-in for restricted data, event log, incident procedure, vulnerability analysis. For restricted data: logs of the database and of users, integrity control, encryption by ST RK 1073-2007 from level 3, processing in Kazakhstan | step-up, audit, ledger, own encryption keys; the encryption standard is open |
| [Health Code](https://old.adilet.zan.kz/rus/docs/K2000000360), article 273 | the diagnosis and even the fact of a visit to a doctor are secret; connecting such data with other databases needs consent | separate service `absence`, own consent at upload |
| [AI law](https://old.adilet.zan.kz/rus/docs/Z2500000230), articles 7, 17, 21 | users know that AI is used and may object; rating people over time by behaviour and reading emotions without consent are forbidden, with exceptions set by law. A system where a person always decides counts as low autonomy | label on every AI result, signals per attempt only, no emotion analysis |

So a pilot with up to 10,000 people counts as medium. With more people the operator counts as large. That adds the notice, an independent audit and penetration tests, see [pentest.md](pentest.md).

## Medical data

- The student uploads a certificate only in the web client, on a host that no proxy abroad decrypts. AI clients and Telegram get no upload for it.
- `absence` keeps the file with a key of its own. An officer who is assigned to the request opens it after a passkey check, with a purpose, and the opening is recorded. Download is off by default.
- Everybody else sees "excused by order", number and dates. The words illness, medical and certificate do not appear in statuses, file names, events, notices or logs of other parts, because the fact of a visit is protected too.
- The reason stays in the request, never in the order. The process is in [excused-absence.md](../product/excused-absence.md).
- Accommodations, for example extra time, follow the same rule: teachers see the extra time without the reason.

## Consent

Consent is separate for each purpose. Refusing one never closes a course or lowers a result.

| Purpose | Without consent |
|---|---|
| Work with the platform for studies | the university decides which legal ground applies |
| Certificate upload | paper way at the dean's office |
| Telegram messages about own deadlines | neutral message or in-app inbox only |
| Own AI client through MCP, grades asked separately | web client offers everything |
| Webcam and agent, if ever approved | another way to take the exam |
| Recording of typing in code tasks | only the current text and a few last versions are kept |
| Use of work or logs for research | data is not used |

A record holds person, purpose, text version, language, time and withdrawal. Some students are under 18. The present specification assumes adults, so consent of a legal representative has to be solved before a real pilot.

## What may leave Kazakhstan

| Way out | What goes | Rule |
|---|---|---|
| Public site and its CDN | public class | allowed |
| Cloudflare R2 for course files | course class after the teacher's mark | later, only if measurements show a need |
| Checkpoints of the grade ledger | number of entries, root hash, signature | allowed; entries and their hashes stay, because [EDPB guidance](https://www.edpb.europa.eu/system/files/2026-07/edpb_guidelines_202502_blockchain_v2_en.pdf) treats salted hashes of people's data as personal data |
| Modal and other foreign GPUs | public and synthetic sets | real student data never; the launcher checks the class |
| Foreign language models called by Examory | public or synthetic text | student work never |
| Student's own AI client | only the own data of this student | separate consent, can be revoked |
| Teacher's AI client | course configuration and counts | no names, no work, no grades |
| Telegram, web push | public or neutral text; own deadlines after consent | no grades, reasons, medical facts or signals |
| Proxy that decrypts signed-in traffic | personal data in transit | closed until a written legal answer, see [edge.md](../operations/edge.md) |
| GitHub, issue trackers, AI coding tools | code and invented data | no real person, no screenshots of real accounts |
| Hosted monitoring abroad | nothing | own observability stack |

## How long data is kept

The university has to approve these periods. The first, second and third row and the backups come from section 6.2 of the specification. Nothing is deleted automatically today, and no pull request contains such a job. Kafka topics and other copies: [data.md](../architecture/data.md).

| Data | Period | Then |
|---|---|---|
| Webcam and agent recordings | 7 days after the exam | deleted |
| Risk signals, learning events, analytics | 180 days after the course | deleted or anonymous statistics |
| Work, answers, grades, consent, audit | 1 year after the course | deleted, or archived if the university must keep it |
| Certificate file | until the period set by the university ends; the order stays | file and its key deleted |
| Link between person and ledger | with the grades | removed; the chain still verifies with random ids |
| Unsent drafts of code and work | end of the course (proposal) | deleted |
| Incoming Telegram message text | not stored | only command and encrypted sender id |
| Telegram and AI client links | until unlinked, end of study or 180 days without use (proposal) | deleted |
| Backups | 30 more days | expire; a restore repeats the deletions |

An appeal can hold single records. The hold names an owner, a reason, the scope and an end date. Pseudonyms are still personal data; only statistics that cannot be traced back may stay.

## Requests and incidents

| Event | Time limit | Who |
|---|---|---|
| Person asks what is stored, or wants a copy | one page and an export in the profile; the exact legal time limit has to be checked | service desk of the operator |
| Correction | 1 working day after a document proves it | operator |
| Objection to automated processing | 3 working days | a named person, never the system |
| Breach of personal data | notice to the authority within 1 working day after it is found | operator; the team stops the leak and keeps the logs |

The incident steps are in [runbooks.md](../operations/runbooks.md).

## In the repository

It is public. Test people have invented names and addresses of a reserved domain such as `example.com`. No real work, marks, chat ids, screenshots or logs. Research exports get pseudonyms, and the key stays outside the repository.

## Questions for a lawyer and the university

1. Is the university the operator during the pilot, on which legal ground, and at which size level?
2. Is a proxy that decrypts traffic abroad a cross-border transfer?
3. Do OpenBao and PostgreSQL encryption satisfy ST RK 1073-2007, or is a certified product needed?
4. How long must grades, orders and certificates be kept, and may a ledger remove only the link to the person?
5. Which risk level does Examory have under the AI law?
6. May employees use Telegram and foreign AI clients for work, and what applies to students under 18?
