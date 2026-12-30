# Threat model

Read this when you design a feature that crosses a trust border, review a risky change, or plan a security test.

Method: who wants what, where the borders are, what can go wrong, which control stops it and which test proves it. Rules that follow from it are in [invariants.md](invariants.md). Open holes are not described here, see [pentest.md](pentest.md).

State on 28 December 2026: main has no services and nothing is deployed for real users. "Today" in the tables means the open pull requests. Controls are planned unless the column "Today" names one. "None" means that the feature or the control does not exist yet.

## Who could attack

| Actor | Wants | Has |
|---|---|---|
| Student | a better grade, more time, the questions early, somebody else's work | own account, own device, scripts, AI agents, one campus address shared with others |
| Group of students | the same, and the best defence place | many accounts, photos of codes |
| Teacher | a favour for somebody, or relief from pressure | right to grade in own courses |
| Staff member | to look at data out of curiosity | rights of an office |
| Administrator or team member | to change history without a trace | servers, databases, keys |
| Outsider | data, ransom, fame, downtime | internet, leaked passwords, known flaws |
| Taken-over component | whatever its identity allows | one container, one key, one dependency |
| Text with instructions | to make an AI agent act for the attacker | a place in a file, news item or task |

Two real cases. On 1 December 2026 the company behind Platonus [confirmed an incident](https://www.kt.kz/rus/incidents/v_kazahstane_proizoshel_sboy_v_sisteme_platonus_1378005037.html) and limited outside access at eight universities. In the United States a former student [used a key logger](https://www.justice.gov/usao-sdia/pr/former-student-sentenced-causing-damage-university-iowa-computer-network) to get passwords of professors and changed grades.

## What we protect

| Asset | Worst outcome |
|---|---|
| Grades and their history | a false result that nobody can prove false |
| Attendance and orders | a student loses the exam, or gets in without right |
| Attempts and answers | lost work, stolen time |
| Questions, answer keys, hidden tests | an exam has to be repeated |
| Risk signals and evidence | an honest student is accused, or methods become known |
| Certificates and reasons of absence | medical secret made public |
| Accounts, passkeys, tokens, service keys | everything above |
| Availability at an exam start | a whole group cannot write |

## Trust zones (target)

```mermaid
flowchart LR
  P[Browser] --> W[web]
  A[AI clients, CLI, Telegram] --> CH[mcp, telegram]
  W --> C[core]
  CH --> C
  W --> X[exam]
  W -->|passkey| G[gradebook]
  G --> N[notary]
  W --> R[integrity-review]
  X -->|events| R
  W --> M[absence]
  M -->|order, dates| C
  W --> F[files, coderun, sandbox]
```

Every arrow that is missing is a rule. There is no way from the channels to `exam`, `integrity-review` or the documents in `absence`, and none from `integrity-review`, `core` or the sandbox to a grade write. Published grades and the state of an excuse request reach the channels through read-only endpoints. The four zones with their own database and keys are `gradebook`, `integrity-review`, `absence` and `exam`. The gateway and a possible proxy in front give no rights.

## Threats

### Grades and rights

| Id | Threat | Control | Test | Today |
|---|---|---|---|---|
| T-01 | A stolen teacher session publishes grades | passkey over the hash of the command, fresh sign-in, session list | replay a copied cookie: publishing fails, alert appears | session only, #31 and #56 |
| T-02 | A taken-over web server shows one list and has another signed | strict content policy, digest check, summary by a second channel | change one point after "prepare" | none |
| T-03 | A teacher changes a published grade as a favour | reason, second person, visible history, sampling | self-approval in API and database fails | history in #56 |
| T-04 | Somebody with database rights rewrites or restores old rows | owner role without login, hash chain, outside checkpoints | rewrite a row in a copy; alarm within 5 minutes | trigger in #31, #56 |
| T-05 | An administrator gives themselves the teacher role or activates a passkey | second person for staff roles, mandates and passkeys | try to publish with all admin rights | roles in #31, no second person |
| T-06 | Weight, rubric, late rule or deadline changes a result silently | published grade keeps its inputs, change set with preview | change each field through each channel | rubric and change sets do not exist |
| T-07 | A student reads or changes objects of others by another id, field or method | check in the owning service, 404 for ids of other people's objects, strict bodies | generated matrix of role, object, field, method | negative tests in #31, #50; the matrix is planned; analytics (#67, #68) stays off the gateway until it is covered |
| T-08 | Rights stay after a role, group or job ends | current relation is asked, dated roles, revocation | end a role now, next request fails | token life of 10 minutes in #31; asking at each request is planned |

### Signals, attendance, medical data

| Id | Threat | Control | Test | Today |
|---|---|---|---|---|
| T-09 | A scorer or `integrity-review` is taken over and writes a grade | other database, identity, topics; no route | write attempts from its container all fail | rule kept in code, same service and database, #31 and #56 |
| T-10 | An honest student is accused | stated error rate, abstaining, review, release step, answer | planted false signals in a teacher study | review in #31, not calibrated |
| T-11 | A student learns about an open signal or the threshold | neutral texts, no field in student answers | marker words in all student answers | student cannot read signals, #31 |
| T-12 | False attendance: stolen session, photo of a QR code, queue event | only a teacher confirms, passkey for late changes, notice to the student | every client on every attendance route | none |
| T-13 | Forged or reused certificate | officer checks the source, keyed hash of number and issuer, second look for long periods | same certificate from two accounts, also as a new photo | none |
| T-14 | Medical facts leak through a status, event, log or message | own service, key and host; neutral words | marker words in a certificate, search everywhere | none |

### Exams

| Id | Threat | Control | Test | Today |
|---|---|---|---|---|
| T-15 | Questions or keys are known before the start | encrypted paper per attempt, key at the start, no answer key in it | open one second early; search the package | keys hidden from students, #31 |
| T-16 | A student gains time with a wrong clock, a second device or an offline phase | server clock, one writing device, late answers kept apart | wrong clock, sleep, late batch | server clock in #31 |
| T-17 | Course content comes through an agent or tutor during the attempt | content lock in the services | one second around each border, stopped lock source | none |
| T-18 | Student code leaves the sandbox or fakes a pass | one-use virtual machine, no network, verdict outside | set of hostile programs on each release | no code tasks yet |
| T-19 | Somebody blocks a class: wrong passwords, flood from one address | limits by account and source together, exam traffic apart, early sign-in | 1,000 users and one flooder behind one address | limits in #31, #69 |
| T-20 | A control service or the edge fails during an exam | attempt token, own exam database, local answers, direct path | stop each service in turn in a rehearsal | saving without `courses`, #70 |

### Channels, files, web

| Id | Threat | Control | Test | Today |
|---|---|---|---|---|
| T-21 | A token of an agent, CLI or bot reaches a forbidden route | closed by default, own audience and scopes, no scope for such routes | all routes with all token types | one token type only |
| T-22 | Text in a file or news item steers an agent | drafts only, approval on the web, text marked as untrusted, no student text for the teacher's agent | hostile text set with real clients: no live change | none |
| T-23 | An agent hides one bad change in a long list | summary from server data, unusual items first, undo | list of 60 changes with one wrong date in a teacher test | none |
| T-24 | Somebody links their Telegram to another person's account, or the bot token leaks | link starts and is confirmed in a signed-in session; one holder of the token; switch that stops Mini App sessions | second browser, old state, rotation drill | none |
| T-25 | A malicious file attacks a parser, a reader or another user | quarantine, sandbox without network, clean copy, separate domain | hostile file set, script opened by direct link | text files only, #58 |
| T-26 | Script, form on another site or shared cache in the web client | content policy with nonces, HttpOnly cookie, origin check, no caching of private pages | injected script, form on another site, two users in parallel | origin check in #31; token in page memory, #63 |
| T-27 | A server fetches an address chosen by an attacker | list of allowed targets, public addresses only, no redirects | private, local and changing addresses | no such feature |

### Platform and data

| Id | Threat | Control | Test | Today |
|---|---|---|---|---|
| T-28 | A forged or repeated event creates a signal, excuse or notice | identity per service, topic rights, one effect per `event_id` | publish with the credential of another service; deliver ten times | deduplication in #31; topic rights planned |
| T-29 | A leaked service secret opens another service | short-lived identities, secret store, mutual TLS | use a copied credential elsewhere | generated secrets in #31; workload identities planned |
| T-30 | A dependency or CI action is replaced | pinned commits, waiting time for new versions, signed images | unsigned image is refused | `govulncheck` and `pip-audit` in the CI of #31 |
| T-31 | A secret or personal data gets into the public repository | hooks, review, scan of the history | planted fake token is stopped | hook in the agent workspace |
| T-32 | Personal data leaves Kazakhstan | egress list, class check, no proxy abroad for signed-in traffic | call to an unlisted host fails | nothing deployed |
| T-33 | Backups are lost, or bring deleted data back | second store with other credentials, weekly restore, list of deletions | delete backups with production credentials: fails | no backups |

## What remains

These risks are accepted for now and named in the thesis.

- Two people who agree on a false grade, or a teacher under pressure who signs it.
- A teacher's computer that is remotely controlled at the moment of the passkey touch.
- Help from a second device or another person, and an assistant that drives the student's own browser.
- The three members run nearly everything. Until a witness outside the team exists, independence of the notary is limited.
- Foreign AI providers and Telegram keep what users send them.

## Keeping it current

A task that adds a border, a client, an external service or a new kind of data adds a row here with a control and a test, in the same pull request. The matrix behind T-07 and T-21 lives in the code, and CI refuses a route without an entry (planned). All three members review this page before each round of tests.
