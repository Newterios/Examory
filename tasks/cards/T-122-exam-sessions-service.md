# T-122 A monitored exam starts only after recorded consent and ends cleanly

Owner: Yerdaulet. Phase: 5. Depends on: T-041, T-047, T-049. Size: L. YouTrack: LMS-171.

## Goal

The server knows what a student agreed to before anything is captured, stops capture when the consent ends, and closes each monitored session exactly once. A student without the needed device gets the path that the teacher set.

## Read

- `docs/02_requirements/technical_specification.md`: FR-47 to FR-57, NFR-8, sections 6.1 and 6.2
- `docs/03_architecture/events.md`: `exam.started`, `exam.ended`, `exam.agent_signal`
- `documentation/security/exam-integrity.md`, section on webcam and agent
- `docs/04_uml/seq_exam_proctoring.puml`
- `services/event-collector/internal/collector/collector.go` (arrives with #49)

## Do

1. Build `exam-sessions` as a part of service `exam` in `services/exam/internal/sessions`, with its own schema and database role. Saving an answer must not call it.
2. Tables: `monitoring_policy` (quiz, version, scopes `webcam` and `agent`, checks list version, alternative path, contact), `exam_session`, `participant`, `consent` (person, text version, language, scopes, given at, withdrawn at; append-only), `readiness_check`, `interruption` (from, to, cause), `evidence_object`, `session_end` (unique per session).
3. Session states: planned, consented, ready, active, ended. End reasons: completed, timeout, withdrawn, interrupted.
4. Teacher routes under `/api/exams/v1`: create and read a session policy for an own quiz, list participants with their state, set the alternative path. The policy freezes when the first consent exists; a change makes a new version and asks again.
5. Student routes: `GET /sessions/{id}/notice`, `POST /sessions/{id}/consent` with a separate yes for each scope, `POST /sessions/{id}/readiness`, `POST /sessions/{id}/start`, `POST /sessions/{id}/withdraw`.
6. Allow a webcam-only session. The UML files ask for both consents; FR-57 (must) wins. Correct `docs/04_uml/seq_exam_proctoring.puml` and `docs/04_uml/data_model.puml` with a note.
7. Refusal means: no `exam.started`, no upload grant, no agent token. The student gets the alternative path (webcam only, supervised room or other assessment) and the contact. The teacher sees the path and no mark.
8. Publish `exam.started` once, only after the consent row is committed, and `exam.ended` once through the outbox. The end by timeout and a normal end can arrive together; the unique row decides.
9. On withdrawal revoke upload grants and the agent token at once, tell the clients through the event stream, and refuse later data. Capture must stop within 5 seconds. The attempt continues or moves to the alternative path as the policy says; it never fails.
10. A lost heartbeat creates an interruption and nothing else. Saved answers stay.
11. Store evidence in a separate bucket with its own key and account. Issue short upload grants per session and part, and read links of at most 10 minutes for the assigned teacher. Record each opening.
12. Delete evidence 7 days after `exam.ended` with a job, keep an expiry marker without content, and honour an appeal hold with owner, reason and end date. `video_ref` in the event is an opaque reference.
13. Let `event-collector` accept `exam.agent_signal` for an active, consented session only and publish it to `lms.exam_telemetry`, which keeps 7 days. Today the contract keeps it 90 days; change it with the skill `change-contract`.
14. Keep the whole part behind a switch that is off until the answers of T-047 are recorded. The specification assumes adults. For a minor the consent of a legal representative is unsolved, so the service offers the alternative path.

## Done when

- [ ] Refusal test: no event, no grant, no stored object, and the alternative path is recorded (AC-10; fails today, no such code exists).
- [ ] Start without consent, with an old text version and with a missing scope is refused.
- [ ] Normal end, timeout, withdrawal and all three at once give exactly one `exam.ended` (AC-11).
- [ ] After a withdrawal an upload and an agent signal are refused within 5 seconds, and no grade changed.
- [ ] With the sessions part stopped, answers of a running attempt are still saved.
- [ ] A disconnect of 2 minutes gives one interruption, and no signal follows from it.
- [ ] Evidence older than 7 days is gone from store, thumbnails and links; one with a hold remains.
- [ ] Another teacher, an administrator and another student cannot open evidence or consent details.

## Do not

- Do not recognise identity by face and do not analyse gaze, voice or emotion.
- Do not put video, frames or process lists into Kafka or logs.
- Do not build the screens (T-123) or the agent (T-124).
- Do not use real students before the university has approved it.
