// Stop: work that changed files must have a history entry. Asks once per state of the work, never in a loop.
import { createHash } from "node:crypto";
import { git, loadState, newest, readInput, rootOf, saveState, sessionWork } from "./lib.mjs";

const input = readInput();
const root = rootOf(input.cwd || process.cwd());
const state = loadState(root, input.session_id);
if (!state || input.stop_hook_active) process.exit(0);
if ((input.background_tasks || []).some((t) => t.status === "running")) process.exit(0);

const { work, log } = sessionWork(root, state);
if (!work.length || (log.length && newest(root, log) + 2000 >= newest(root, work))) {
  if (state.unlogged) saveState(root, input.session_id, { ...state, unlogged: undefined });
  process.exit(0);
}

const print = createHash("sha1")
  .update([git(root, "rev-parse", "HEAD"), newest(root, log), ...work.slice().sort()].join("\n"))
  .digest("hex");
const reminded = state.reminded || [];
saveState(root, input.session_id, {
  ...state,
  reminded: [...new Set([...reminded, print])].slice(-20),
  unlogged: { at: Date.now(), branch: git(root, "branch", "--show-current"), files: work.length },
});
if (reminded.includes(print) || reminded.length >= 5) process.exit(0);

process.stdout.write(
  JSON.stringify({
    decision: "block",
    reason:
      `This session changed ${work.length} file(s) (${work.slice(0, 5).join(", ")}${work.length > 5 ? ", ..." : ""}) and documentation/history has no entry newer than them. ` +
      "If the task is finished or you are handing back to the user, follow the finish-session skill: write or update this session's history file, INDEX.md, NOW.md and the task status. " +
      "If the user is in the middle of a small back-and-forth, just finish your answer; you will not be asked again for the same state.",
  }),
);
