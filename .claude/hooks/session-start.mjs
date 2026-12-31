// SessionStart: a short, current picture of the project. Plain stdout is added to Claude's context.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { allStates, git, loadState, readInput, rootOf, saveState } from "./lib.mjs";

const input = readInput();
const root = rootOf(input.cwd || process.cwd());
const read = (p) => (existsSync(join(root, p)) ? readFileSync(join(root, p), "utf8") : "");
const out = [];

if (!loadState(root, input.session_id)) {
  const dirty = git(root, "status", "--porcelain=v1", "-z", "--untracked-files=all")
    .split("\0")
    .filter(Boolean)
    .map((l) => l.slice(3));
  saveState(root, input.session_id, {
    startedAt: Date.now(),
    head: git(root, "rev-parse", "HEAD"),
    branch: git(root, "branch", "--show-current"),
    dirtyAtStart: dirty,
    reminded: [],
  });
}

const branch = git(root, "branch", "--show-current") || "detached HEAD";
const [behind = "?", ahead = "?"] = git(root, "rev-list", "--left-right", "--count", "origin/main...HEAD").split(/\s+/);
const changed = git(root, "status", "--porcelain").split("\n").filter(Boolean).length;
out.push(`Examory session. Branch ${branch}: ${ahead} commits ahead of origin/main, ${behind} behind, ${changed} uncommitted files.`);

const now = read("documentation/state/NOW.md");
const block = now.match(/<!-- session:start -->([\s\S]*?)<!-- session:end -->/);
const checked = now.match(/Checked against origin\/main ([0-9a-f]{7,40})/)?.[1];
const moved = checked ? Number(git(root, "rev-list", "--count", `${checked}..origin/main`) || 0) : 0;
if (moved) out.push(`The state below was written ${moved} commits ago (origin/main has moved since ${checked}). Look at git log ${checked}..origin/main before relying on it, and correct NOW.md in this session.`);
if (block) out.push(block[1].trim().split("\n").slice(0, 40).join("\n"));

const last = read("documentation/history/INDEX.md")
  .split("\n")
  .filter((l) => /^- \d{4}-\d{2}-\d{2}/.test(l))
  .slice(0, 3);
if (last.length) out.push("Last sessions:\n" + last.map((l) => l.slice(0, 220)).join("\n"));

const doing = read("tasks/BOARD.md")
  .split("\n")
  .filter((l) => /^\|\s*\[?T-\d+/.test(l) && /\|\s*doing\s*\|/.test(l))
  .slice(0, 6);
if (doing.length) out.push("In progress:\n" + doing.join("\n"));

const lost = allStates(root).filter((s) => s.unlogged && s.id !== String(input.session_id));
if (lost.length) {
  const s = lost.sort((a, b) => b.unlogged.at - a.unlogged.at)[0];
  out.push(`An earlier session on branch ${s.unlogged.branch} ended without a history entry (${s.unlogged.files} files). Tell the user once; the finish-session skill can still write it.`);
}
if (git(root, "config", "--get", "core.hooksPath") !== ".githooks") {
  out.push("Git hooks are off in this clone, so AI co-author lines are not removed. Run: node scripts/ai/setup.mjs");
}
if (input.source === "compact") out.push("The conversation was just compacted. Re-read the task card in tasks/ before continuing.");

process.stdout.write(out.join("\n\n") + "\n");
