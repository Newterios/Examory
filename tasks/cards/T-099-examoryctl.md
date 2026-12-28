# T-099 A teacher or registrar manages a course as files with examoryctl

Owner: Aitbek. Phase: 4. Depends on: T-055, T-066, T-068, T-077. Size: L. YouTrack: LMS-151.

## Goal

A teacher downloads a course as a folder of YAML files, edits it, sees the server's difference and applies it after an approval on the web. Moving one deadline for one group takes one command. A registrar sends roster and timetable files the same way. Requirements: FR-331 to FR-334.

## Read

- `documentation/product/agents-and-bots.md` (section "Command line: examoryctl")
- `documentation/product/requirements/channels.md` (FR-331 to FR-334; FR-335 is not built here, see `documentation/product/ideas.md`)
- `documentation/architecture/decisions/ADR-011-change-sets.md`
- `documentation/product/academic-model.md`
- `documentation/product/live-coding.md`

## Do

1. Create the Go module `cli/examoryctl` with one static binary for macOS, Linux and Windows. Suggested libraries: cobra, go-keyring, `go.yaml.in/yaml/v4`, `santhosh-tekuri/jsonschema/v6`; take the newest patch versions.
2. `login`: browser sign-in at Keycloak with PKCE and a loopback address, client `examoryctl` registered in the realm settings of T-036, scopes `config:read` and `config:draft`. Open the needed routes for channel `cli` by name in the services and in the rights matrix of T-041. No device code flow. Tokens go only into the system key store. Without a key store the command explains this and stops; it writes no file. `logout` revokes the grant.
3. Folder format: `course.yaml`, `schedule.yaml`, `assignments/<key>.yaml`, `groups/<code>.yaml`. A group file holds only differences. Objects are maps with keys. A missing key means "no change"; deleting needs `remove: true`. The first line of each file names the JSON Schema, which is generated from the Go types of the server.
4. `pull`: stable key order, so the next `plan` is empty. `validate`: works offline, reports file, line and field, refuses duplicate keys, unknown keys, YAML aliases and files above a size limit.
5. `plan`: sends the files, the server creates a change set through the API of T-055 and returns difference, warnings, risk class and hash. Exit codes: 0 no change, 1 error, 2 changes. `--json` prints the same data. `show` prints an existing change set.
6. `apply <id>`: always needs an approval bound to this hash. The command opens or prints the review page of T-077 and waits. The approval on the web starts the apply on the server, and the command reports the result. The CLI token has no right to approve or apply. There is no time-limited right to apply.
7. `set <path> <value> --group <code> --reason <text>`: one change set for one field, with the same approval. Dates accept local time in `Asia/Almaty` and rules such as "week 8, Friday, 23:59"; the output shows weekday, date and offset.
8. `diff-groups`, `history`, `open`, `revert <id>`. A revert creates a new change set and follows the same risk rule.
9. `import roster <file.csv>` and `import timetable <file.csv>` for a registrar call the import of T-066 and print created, changed and ended rows. Conflicts are listed and block the apply. No own CSV rules here.
10. `code init`, `code test`, `code validate` use the package library of T-068; `code push` uploads the package as a draft. A task that is open or has a submission is changed only through a change set. There is no command for rejudging and none for grades.
11. Defence settings are the key `defence:` in the assignment and group files, there is no separate command. A change that removes places or touches a round that already collects entries is shown as waiting for the next round.
12. Errors of the server keep their stable code. A hint is printed for `stale_revision`, `unknown_group`, `field_not_allowed` and `not_your_group`. Text from other people is printed without terminal control characters.
13. Tests: golden files for pull and plan, a fuzz test for the parser, an integration test against Compose. Add three invented sample courses, two with group files, and validate them in CI.
14. Prepare a release job with checksums and signatures. Do not publish a release without the owner's yes.

## Done when

- `pull` followed by `plan` returns exit code 0 on all three sample courses. Today the binary does not exist.
- `examoryctl set assignments.a3.due 2027-02-10T23:59 --group SE-2424 --reason "lab closed"` creates one change set, and after approval only this group has a new date.
- A file changed after the approval, an expired plan and a changed base revision are refused.
- A holiday, an unknown group, a duplicate key and an alias bomb each give an error with file and line, exit code 1.
- A CLI token gets 403 on approve, grade, attendance, excuse, signal and question bank routes.
- A search of the home folder, the log and the process list after a full run finds no token.
- Importing the same roster file twice shows no change the second time.
- The integration test runs on macOS, Linux and Windows runners.

## Do not

- Do not connect to a database or repeat server rules in the client.
- Do not put student names, grades, tokens, quiz answers or personal exceptions into course files. Roster files of the registrar are the one exception, and `pull` never writes them.
- Do not add a `--yes` or `--force` option that skips the approval.
