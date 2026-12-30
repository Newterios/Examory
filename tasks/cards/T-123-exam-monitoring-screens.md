# T-123 Students see what is monitored, teachers see one timeline per exam

Owner: Syrym. Phase: 5. Depends on: T-086, T-122. Size: L. YouTrack: LMS-172.

## Goal

Before anything is recorded a student knows what, why, who sees it and how to stop. During the exam the invigilator can help people, and afterwards a teacher reads one calm timeline. Requirements: FR-269, FR-272.

## Read

- `docs/02_requirements/technical_specification.md`: FR-48, FR-50, FR-53, FR-56, section 6.1
- `documentation/product/exams.md`: life of an exam, fairness, limits of monitoring
- `documentation/security/exam-integrity.md`: what we tell people
- `docs/04_uml/prototypes/README.md` and `docs/04_uml/prototypes/proctoring_consent.png`
- `documentation/web/design.md`

## Do

1. Consent screen in the exam client: purpose, data, who can open it, storage of 7 days, how to withdraw, the alternative path and a contact. Show the five checks of the agent exactly as in specification section 6.1. Give one unticked choice for webcam and one for the agent.
2. Add the list "This is no violation": looking down to write, a lost connection, leaving the picture for a moment, a second attempt to connect, extra time. The team fixes the wording together with the university.
3. "No" is as easy to press as "Yes". After a refusal show the alternative path of `exam-sessions` and stop. Do not ask again and do not touch the camera.
4. Readiness check, after consent only: camera permission, own picture shown only on the device, connection, agent status, free storage. Every failure names a next step: how to allow the camera, how to start the agent, whom to call. A student without Windows sees the path of the teacher.
5. Record only after `POST /sessions/{id}/start` has succeeded. Use `MediaRecorder` with video and without sound. Upload parts with the grants of T-122. If an upload fails, keep it in memory up to a limit, then drop it and report an interruption. Answers always go first.
6. Show a visible status during the exam: camera on, agent connected, a button "Stop monitoring" with a plain explanation of what happens to the exam. Stop all tracks at once when the student withdraws, the session ends or the tab closes.
7. Invigilator screen for a session: name, seat or room, state (not started, ready, working, offline since, finished), last saved answer. It updates through the event stream and says when its own data is old. The same screen works for an exam without monitoring (FR-272). It shows no answer and no risk signal.
8. Actions of the invigilator, each with a reason and an audit record: extend time for a student or a room, move a student to another computer (confirm the new writer lease of T-049, FR-269), note an incident, send an announcement. Show a preview of who is affected before saving.
9. Timeline page after the exam: start, answers saved, interruptions, change of device, extensions, agent observations, camera segments with links that expire, incident notes, end. Neutral colours. Every entry has a text and a time in the zone of the exam.
10. Label interruptions "technical". Put the list from step 2 beside the timeline. Expired evidence appears as "deleted after 7 days".
11. A decision about a signal happens at the review desk (T-121). The timeline has no decision and no grade.
12. All texts in Kazakh, Russian and English, usable with keyboard and screen reader. A changed status is announced once and does not steal the focus.

Edge cases: camera used by another program, camera unplugged in the exam, two cameras, permission withdrawn in the browser, reload during recording, a phone, sleep of the laptop, a student who withdraws in the last minute.

## Done when

- [ ] Browser test: before the consent and after a refusal `getUserMedia` was not called and no upload request exists (AC-10; fails today, there is only a picture of the screen).
- [ ] The five checks on the screen equal the text of the specification, compared by a test.
- [ ] After "Stop monitoring" all media tracks have ended within 5 seconds and the answers are still on the server (AC-11).
- [ ] With the evidence store down a student finishes the exam and all answers are saved.
- [ ] An invigilator extends the time of a room, and each affected clock changes without a reload.
- [ ] The timeline of a fixture session shows a disconnect as technical, in the right order, and an expired object without a broken link.
- [ ] A teacher of another course and an administrator cannot open the timeline.
- [ ] axe finds no serious problem, and the consent screen works at 360 px and 200 % zoom.

## Do not

- Do not show a student's camera picture live to other students or on the invigilator screen.
- Do not warn, block or stop a student because of an observation.
- Do not add a score, a counter of "violations" or red alarm colours.
- Do not use recordings of real people in tests, stories or screenshots. Use generated video.
