# T-129 Safe Exam Browser can be required for one exam

Owner: Aitbek. Phase: 5. Depends on: T-122. Size: M. YouTrack: LMS-178.

## Goal

A teacher switches Safe Exam Browser on for one exam. Students can prepare for it before the day, the server checks the browser on each request, and a student who cannot use it takes the path that the teacher set. Requirements: FR-276.

## Read

- `documentation/product/exams.md`: preparation, limits of monitoring
- `documentation/security/exam-integrity.md`: order of measures
- `documentation/architecture/decisions/ADR-021-exam-continuity.md`
- `docs/02_requirements/technical_specification.md`: FR-57

## Do

1. Read the developer documentation on safeexambrowser.org about the Config Key and the Browser Exam Key: header names, what exactly is hashed, and the JavaScript interface for clients that send no headers. Write the version and date into the README. Do not take these details from memory.
2. Extend `monitoring_policy` of `exam-sessions` (T-122): `seb_mode` (off, required), minimum version per system, accepted keys, alternative path. The research notes name 3.10.3 for Windows and 3.7.2 for macOS; check the present ones. Version 3.5.0 for Windows had a clipboard flaw (CVE-2024-37742), so an old version is refused with a link to the new one.
3. Generate the configuration file per exam on the server: start address of the exam client, allowed hosts (exam host, file host for the paper, sign-in, campus host of T-143 when it exists), quit rule. No secret and no personal data stand in it. Store its version with the policy.
4. Add one check in service `exam`, used by every route of an attempt. It computes the expected value from the full public address and the accepted keys and compares in constant time. Take the address from configuration, because the service stands behind a gateway and sees another host.
5. Apply the result by kind of request:
   - start, paper download, key of the paper: refused with `seb_required` and a next step
   - answer batch and submit: always stored, the failed check is written as a neutral interruption. An acknowledged answer is never lost (INV-15)
6. Accept several keys at a time, so a new browser version on the exam day can be added by an authorised person with a reason. The change works at once and is audited.
7. Student guide in three languages: download from the official site, version, opening the file, sign-in inside the browser, leaving it. Add a practice attempt with the same configuration that says "ready" or names the problem. Offer it as soon as the exam is scheduled.
8. Student who cannot use it (Linux, phone, managed computer, assistive technology): the readiness check offers the teacher's path before the exam. The invigilator can grant it for one student during the exam with a reason, and it does not appear as a mark.
9. Test sign-in with a passkey inside the browser. If it does not work, use a one-time code from the signed-in web page that opens only this attempt.
10. Teacher view: how many students did the practice attempt, who has no ready device, which path each student takes.
11. Write down what a passed check means: a hurdle on the same computer. It is no proof of honesty and is shown nowhere as one. Keep known remaining risks in the private notes of the pentest and out of this public repository.

Edge cases: reload, reconnect after a lost network with buffered answers, change of computer in the exam, two exams on one day with different files, a wrong clock, a switch by the teacher after the first student has started (refused, a new policy version is needed).

## Done when

- [ ] With `seb_required` a normal browser cannot start or read the paper and gets a page with the next step (fails today, the option does not exist).
- [ ] Table tests for a right key, a missing key, a wrong key, a key of another exam and a right key with another address.
- [ ] An answer batch with a failed check is stored, and the attempt ends normally with all answers.
- [ ] With `seb_mode` off the exam works as before, and no extra request is made.
- [ ] A practice attempt in the real program on Windows and on macOS is recorded with version and date. A system that was not tested is named as not tested.
- [ ] Granting the alternative path takes effect without a restart, and the teacher list shows the path without a warning colour.
- [ ] A failed check creates no signal, no `exam.ended` and no change of a grade.
- [ ] A check of generated configuration files finds no token, name or student number.

## Do not

- Do not make it the default for quizzes or homework.
- Do not write an own locked browser or add screen capture.
- Do not host copies of the installer. Link to the official download.
- Do not build the Windows agent, that is T-124.
