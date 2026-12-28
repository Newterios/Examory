# T-124 A small Windows agent does five announced checks

Owner: Aitbek. Phase: 5. Depends on: T-122. Size: L. YouTrack: LMS-173.

## Goal

A student who agreed can start a small program that reports five announced facts during the exam, shows what it does, and leaves nothing behind. Safe Exam Browser is a separate task, T-129.

## Read

- `docs/02_requirements/technical_specification.md`: FR-51, FR-57, FR-58 and section 6.1
- `docs/03_architecture/events.md`: `exam.agent_signal`
- `docs/03_architecture/architecture.md`, section 3.2
- `services/event-collector/internal/collector/collector.go` (arrives with #49)
- `documentation/security/exam-integrity.md`, section on webcam and agent

## Do

1. Create a Go module `exam-agent/` for Windows and add it to the table in `AGENTS.md`. Put each check behind an interface, so the logic has tests on any system and the Windows calls have their own.
2. Implement exactly five checks and map them to the contract: names of running processes that match the published list (`suspicious_process`), virtual camera drivers or devices (`virtual_camera`), signs of a virtual machine (`virtual_machine`), an active remote-desktop session (`remote_access`), an active screen-capture session (`screen_recorder`).
3. Compare process names on the device. Send only the name of a match, never the whole list. Keep the list in the repository with a version. The session policy names this version, and the consent screen shows the same one.
4. Pair the agent with a session by a one-time code from the exam page. It gets a token for one session and `event-collector` only. Keep the token in memory.
5. Ask `exam-sessions` for consent and state before the first check. No active, consented session means no check. The agent never starts by itself and installs no service, driver or start entry.
6. Show a window with: monitoring on or off, the five checks in the language of the student, what was sent, and a button to stop. Closing the window stops the checks.
7. Send `exam.agent_signal` when a state changes, plus a heartbeat. `confidence` follows a written rule per check. Add the route to `event-collector`; its present limit of 60 requests per minute and 2 KiB per body is enough.
8. Stop locally when the session ends, the consent is withdrawn, the end time by the server clock has passed, or the server is unreachable for a set time. The last case shows "stopped, no connection" and is an interruption for the teacher (FR-55).
9. After the end remove program files, configuration and logs. If a file is locked, finish at the next start of Windows and tell the student.
10. Run with normal user rights. A check that would need more rights reports "not available" as its own state. It does not raise a signal.
11. Update the agent only through a new signed release. Publish the SHA-256 of each release and the list of processes. Until the team has a signing certificate, releases are marked as test builds; buying one needs the user's yes.
12. Build and test in CI on a Windows runner. Then run once on a clean Windows machine and record version, date and result.
13. Say in the README what the agent cannot see: a second device, a person in the room, a renamed program. Its silence proves nothing.

Edge cases: a virtual machine used for accessibility or by a computer class, a remote-access tool installed but not running, a laptop with Hyper-V features switched on, two monitors, sleep in the exam, a proxy, a changed clock. A teacher sees each of these as a fact with a possible honest reason.

## Done when

- [ ] Without consent the agent performs no check. A test with a fake system interface counts zero calls (fails today, there is no agent).
- [ ] A static test lists all Windows calls of the program and finds none for screenshots, keyboard hooks, clipboard, file reading outside its own folder, browser history or network capture.
- [ ] Every event passes the schema of `exam.agent_signal`, and a marker process that is not on the list never leaves the device.
- [ ] After withdrawal the checks stop within 5 seconds, also with the network cable pulled.
- [ ] On a clean Windows machine: start, five simulated states, end, removal. A comparison of files, registry and tasks before and after shows no rest. The record is in the pull request.
- [ ] The text in the window equals specification section 6.1, compared by a test.
- [ ] A signal of the agent creates evidence for a person and changes no attempt, grade or access.

## Do not

- Do not add a sixth check, a kernel driver, remote control or automatic start.
- Do not block or close programs on the student's computer.
- Do not try to hide the agent or make its removal harder.
- Do not require it from a student without Windows. The teacher's alternative path applies.
