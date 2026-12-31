# Access: who may do what

Read this when you add a route, a role, a token, a client or a service account, or when you need to know whether a sensitive action asks for a fresh sign-in.

Sources: decisions 005, 006, 007 and 012 in [decisions](../architecture/decisions/README.md). The rules without exceptions are INV-18 to INV-21 and INV-25 to INV-27 in [invariants.md](invariants.md).

## Today and target

| Point | In open pull requests | Target (planned) |
|---|---|---|
| Roles | student, teacher, admin, and `system` for the simulator; one per account (#31) | seven roles below, several per person, each with a place (school, course run, group) and dates |
| Groups | one per student, carried in the token (#31) | one group per course run, with dates; the service asks for the current relation |
| Teacher's scope | assigned course (#43, #50) | assigned course and group; the course lead edits the whole run |
| Administrator | writes courses and quizzes (#31, #43), lists signals without evidence (#50) | no academic rights |
| Token | user, role, group; valid 10 minutes, so a change of role works after at most 10 minutes (#31) | also client, channel, scopes, time of sign-in; a lost right stops writes at once and reads within 60 seconds (target) |
| Calls between services | a static service token (#43, #58) | identity of the workload with mutual TLS, no shared secret |
| Sign-in | password, lockout, rotating refresh cookie (#31, #69) | Keycloak with passkeys and step-up |

## Roles and capabilities

All planned. "Own" means the person's own data. Every cell is limited to the place and dates of the role. Deny is the default: what is not listed is forbidden.

| Capability | Student | Assistant | Teacher | Programme head | Dean's office | Registrar | Admin |
|---|---|---|---|---|---|---|---|
| Read course, timetable, deadlines | own | group | course | programme | school | all | no |
| Submit work, take a quiz, sign up for a defence | own | no | no | no | no | no | no |
| Edit course, deadlines, rubrics (change set) | no | no | lead: run; others: own group | no | no | no | no |
| Change weights, formulas, attendance threshold after publication | no | no | proposes | approves | no | no | no |
| Approve a syllabus version | no | no | no | yes | no | no | no |
| Run a defence session | no | if appointed examiner | own groups | no | no | no | no |
| Mark attendance | no | assigned group | own lessons | no | no | no | no |
| Request an excuse, upload a certificate | own | no | no | no | for a student who brings paper | no | no |
| Open a certificate, decide, issue an order | no | no | no | no | assigned request | no | no |
| See "excused by order" and history | own | group | course | no | school | all | no |
| Save draft points | no | assigned group | course | no | no | no | no |
| Publish a grade | no | no | course | no | no | no | no |
| Correct a result after the course run is closed | no | no | no | no | no | with a second person | no |
| Second signature on a correction | no | no | if appointed | if appointed | no | if appointed | no |
| Read grades | own, published | group drafts | course | programme results | admission data | results | no |
| Open signal evidence, confirm or dismiss | released outcome only | no | course and group | no | no | no | no |
| Confirm admission to an exam | sees and objects | no | no | no | school | yes | no |
| Calendar, holidays, groups, enrolment, finals | no | no | no | no | no | yes | no |
| Accounts, settings, retention | own profile | no | no | no | no | no | yes, staff roles with a second person |

Notes:

- A person with two roles, for example teacher and programme head, never approves their own change.
- An officer cannot decide their own request, and the grader of a work cannot be the only person who decides an appeal.
- Admins see technical records (service, time, object id, result) without content. Reading the audit of grades and evidence is a separate right that is given by two people.
- Who gives the second signature is an open question for the university, see [grade-ledger.md](grade-ledger.md).

## Clients

The rights of a client are the intersection of the person's rights and the scopes of the token. All clients except `web` are planned.

| Capability | web | examoryctl | mcp-student | mcp-teacher | Telegram bot, Mini App |
|---|---|---|---|---|---|
| Timetable, news, deadlines | yes | teacher's courses | own | own courses | own |
| Published course content | yes | teacher's courses | own, closed during the lock | own courses | link only |
| Own published grades | yes | no | read, separate consent | no | link only |
| Work | hand in | no | draft; the student hands in on the web | counts only | link only |
| Defence sign-up | yes | no | yes | no | yes |
| Course configuration | edit | change set | no | change set | no |
| Approve a change set | yes | no | no | no | no |
| Grades, attendance, excuses | by role | no | absence state only | no | no |
| Attempts, signals, question banks, certificates | by role | no | no | no | no |

Tools and commands are described in [agents-and-bots.md](../product/agents-and-bots.md). The word `web` in a token limits software clients. It does not prove that a person is present, because a script or an AI browser can use an open session. Where a person is required, the service asks for a passkey.

## Services

| Service identity | May write | Must never have |
|---|---|---|
| `web` | nothing of its own except sessions; acts with the user's identity | a database role of another service |
| `core` | courses, attendance, defence, change sets, notices | grades, signals, certificates |
| `exam` | attempts and answers | grades, signals |
| `gradebook` | grade ledger | read right on `ai.risk` or on evidence |
| `integrity-review` | signals and decisions about them | route, topic or role to `gradebook` or attendance |
| Scorers | signals on `ai.risk`, own working tables | any grade or attendance right, internet access |
| `absence` | requests, documents, orders | grades; it announces an order, `core` applies it |
| `files`, `coderun`, `judge-node` | files, results of runs | rights to grades or evidence; sandboxes hold no credentials |
| `analytics-api` | nothing in other services | certificates, evidence |
| `mcp-student`, `mcp-teacher`, `telegram` | nothing directly, only calls with an exchanged token | database access, Kafka rights on grade or signal topics |
| `notary` | own check results and checkpoints; reads the ledger | any write right in the ledger |

## Tokens

| Token | Who holds it | Opens | Lifetime |
|---|---|---|---|
| Web session cookie | browser, HttpOnly, opaque | the app host | staff: 1 hour idle, 24 hours in total, as [NIST SP 800-63B-4](https://pages.nist.gov/800-63-4/sp800-63b.html) recommends for level AAL2; students: to be decided |
| Access token of the session | server side of `web` | the audience in the token | 10 minutes in #31, where the page still holds it (#63) |
| Client token | MCP client, `examoryctl`, session of the Mini App | one of our servers, with client and scopes | 10 minutes (target) |
| Exchanged token | `mcp-*`, `telegram` | one service, with user, client, acting service (`act`), channel and scope | 60 seconds (target) |
| Attempt token | exam client, in an HttpOnly cookie (proposed form) | one attempt of one student | until the end of the attempt plus grace |
| Upload permission | browser or CLI | one object with fixed key and size | 5 minutes in #58; 10 minutes for the target |
| File permission | browser | one file for one person | 5 minutes (target), renewed after a new access check |
| Calendar feed address | calendar application | lessons and deadlines of one person | until revoked |

Tokens never appear in a URL, except the feed address and signed storage links, which open nothing else. A service checks issuer, audience, type, algorithm, expiry, client and scope. Token values never reach a log.

## Path of a request

```mermaid
flowchart LR
  R[Request] --> G[Gateway: is the route open on this host]
  G --> T[Service: token, client, scope]
  T --> F[Relation: course, group, office]
  F --> C[Hard denials]
  C --> O[Ownership, state, version]
  O --> A[Action and audit record]
```

Relations are answered by OpenFGA, a service that stores who belongs to which course, group or office. Hard denials are rules written in the policy language Cedar inside `gradebook`, `attendance` and `absence`, and ownership is a local check (ADR-007). The right to grade is checked once more against the mandate, the record in the ledger database that this teacher may grade this course. If a check fails or does not answer, a write is refused. Saving an exam answer needs only the attempt token and the exam database, so it does not depend on these parts. The id of somebody else's object and a missing id both answer 404.

## Step-up: when a fresh proof is needed

The service answers 401 with `insufficient_user_authentication` ([RFC 9470](https://www.rfc-editor.org/rfc/rfc9470.txt)), and the client asks for the passkey.

| Action | Proof |
|---|---|
| Publish one grade or a batch | passkey over the hash of the exact command, valid 5 minutes |
| Correct a published grade | the same with a reason, and the passkey of a second person |
| Approve a change set that can change a result | passkey over the hash of the diff |
| Weights, formulas, attendance threshold after publication | passkey, and the approval of a second authorised person |
| Correct attendance later than 48 hours | passkey and a reason |
| Open a certificate, issue or revoke an order | fresh passkey check, purpose is recorded |
| Export personal data, change admin settings | fresh passkey check |
| Link Telegram, change sign-in data | sign-in not older than 5 minutes, confirmation in the web session |
| New passkey of a staff member | an existing passkey or a check in person; a second staff member activates it, and it signs grades only after a waiting period |

The times are design values. Drafts need no step-up, so a lesson with 25 defences needs one touch at the end. A lost key is replaced through the check in person, never by e-mail alone.

## How it is tested

One table in the repository lists every route with role, client, object and expected answer. CI generates the calls, including ids of other people's objects, ended roles and every token type. A route without a row fails the build. Status: negative tests exist per service in #31 and #50, the generated table is planned.
