# T-143 The campus can take an exam when Cloudflare is down

Owner: Aitbek. Phase: 6. Depends on: T-086, T-134. Size: M. YouTrack: LMS-187.

## Goal

When the whole edge provider fails, students on campus sign in, resume, answer and submit over a direct listener. Two named people can switch it on without Cloudflare.

## Read

- `documentation/operations/edge.md` (section When Cloudflare fails)
- `documentation/architecture/decisions/ADR-021-exam-continuity.md`
- `documentation/architecture/decisions/ADR-020-public-and-app-hosts.md`
- `documentation/product/exams.md` (client, late answers, time extension)
- `documentation/operations/runbooks.md` (Exam day)

## Do

1. Prefer the same host name on campus: campus DNS resolves the application name to the direct listener, with a certificate of our own. Then cookies and answers stored in the browser keep working. A page on another name cannot read the stored answers. If the university cannot change DNS, use a second name and test which cases are lost; write them down.
2. Add the listener to the route file of T-045 with the full exam path: sign-in, session refresh, exam client files, open, answers, submit, attempt state, server time, client events, announcements. Every other route answers 404.
3. Reachability: campus networks and VPN only, on an address that differs from the tunnel path. The name is not in public DNS. Record the remaining risk: certificate logs and the shared uplink. If a separate address is impossible, open the listener only in exam windows and let the owner accept the risk in writing.
4. The listener removes all `CF-*` headers and takes the client address from the connection. Limits count the user or the attempt, never the campus address alone.
5. `EdgeMode` in `exam`: `normal`, `exam_window`, `degraded`, `direct`. The direct listener accepts writes only in mode `direct`. The browser of a student never decides the mode, otherwise a student could avoid client events.
6. Switch: a local command on the origin, reachable by VPN or SSH with a hardware key for two named people, without Cloudflare Access, dashboard or Turnstile. It stores who, when and why, sends `edge.mode.changed` and can also switch the human check off.
7. An outside health check proposes the switch and pages the two people. It may switch by itself only inside an exam window and after repeated failures from two networks. Write the rule and its limits.
8. The client of T-086 already treats an HTML answer as "not saved" and has a list of API addresses. Put the direct address into this list only when the name differs. The client shows a banner in three languages. After the return to `normal` nobody has to sign in again.
9. Record the outage as an interruption for the attempts it touched. The scorer leaves out timing for this interval. Students outside campus get a time extension by the group action of T-049.
10. Exercise with real browsers on staging and the whole edge gone at once: tunnel stopped, Access, Turnstile and the provider's name servers blocked. Cases: tab open, reload, new device, late start, submit in the last minute.
11. Write the runbook as one printable page with names of roles, commands, expected output and the way back. Add the exercise to the list before each exam period.

## Done when

- The automated exercise ends with zero lost confirmed answers and all five cases pass on the campus path. This fails today: no direct listener exists.
- The switch takes at most 2 minutes from decision to the first saved answer (target, measured).
- From an address outside the campus list the listener does not answer.
- In mode `normal` a write over the direct listener is refused, and the refusal is recorded.
- Gradebook, integrity-review, files, MCP and admin routes answer 404 on this listener for every token type.
- Both named people have done the switch once without help, and the record shows time and reason.
- The run creates no additional risk signal compared with a run without an outage.

## Do not

- Do not ask the university's network staff yourself. Prepare the request for the owner.
- Do not open the listener to the internet as a convenience.
- Do not keep a shared password for the emergency way.
- Do not judge lateness by the clock of the browser.
- Do not switch the mode on production without the owner's yes, except in a real outage by the runbook.
