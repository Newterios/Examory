# ADR-021: Exam continuity

Read this when you change how an exam starts, saves answers, ends, or behaves when something fails.

Status: accepted on 30 December 2026. The owner proposed it on 28 December 2026. The supervisor leaves technical decisions to the team, see row 6 of the [feedback log](../../../docs/10_supervisor_feedback.md).
Implementation: planned. Open pull request #31 creates an attempt at the start and stores every answer on the server; #64 is the quiz screen.

## Context

An exam starts for everybody in the same minute and cannot be repeated easily. FR-55 says that lost connectivity is an interruption for review and no evidence of cheating. The heavy work of a start (create the attempt, choose questions, send the paper) falls into one moment.

## Decision

- Attempts are prepared before the start. The encrypted paper is downloaded early, and the key is released at the start.
- The key is separate for each attempt, so a key that one student shares opens no other paper.
- Each answer is first stored on the device, then sent, and repeated until the server confirms. The screen shows which state is true.
- The server clock decides about the start and the deadline.
- The exam path depends only on `exam`, its database and local keys. A token for this one attempt is issued before the start.
- Under load, other traffic is refused first: analytics and export, then MCP and bot, then browsing, then uploads. Exam answers come last.
- When the edge is down, campus clients use the direct host (ADR-020).
- After a failure a named person can extend affected attempts. The extension is recorded.

## Alternatives and why not

| Alternative | Why not |
|---|---|
| Create everything at the start | A peak of thousands of heavy operations |
| Fully offline exam | The server loses control of time |
| Background Sync of the browser as the basis | Missing in some browsers |
| WebSocket for answers | Plain requests that can be repeated are simpler |
| Scaling by load only | Too slow for the first minute |
| Paper exam as the only fallback | Still needed as the last step, and it loses all saved work |

## Consequences

- A second device needs a clear takeover. The server gives the active device a new writer number, so late answers from the old one cannot overwrite newer ones.
- After a network loss many answers arrive together. The scorer must know this and leave out timing for that interval, or it will flag honest students.
- A paper on the device can become old when a question is corrected. The paper has a version.
- Data on a shared computer must be encrypted with a key from the server and deleted at the end.
- Answers that arrive after the deadline are kept apart, and the teacher decides. The page shows the last server receipt before the gap. A confirmed failure of a room gets one decision for the whole group.
- Staff need a rehearsal before each exam period: network off, web server off, edge off, identity off.

## When to revisit

After the first load test with 3,000 simulated students and after the first real exam.

Related: [exams.md](../../product/exams.md), [performance.md](../../engineering/performance.md), [runbooks.md](../../operations/runbooks.md).
