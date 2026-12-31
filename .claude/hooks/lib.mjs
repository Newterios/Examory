// Shared helpers for the project hooks. Node only, no dependencies, works on macOS, Linux and Windows.
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { join } from "node:path";

export function readInput() {
  try {
    return JSON.parse(readFileSync(0, "utf8") || "{}");
  } catch {
    return {};
  }
}

export function git(cwd, ...args) {
  try {
    return execFileSync("git", ["-C", cwd, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "ignore"],
      timeout: 4000,
      maxBuffer: 8 * 1024 * 1024,
    }).replace(/\s+$/, "");
  } catch {
    return "";
  }
}

export const rootOf = (cwd) => git(cwd, "rev-parse", "--show-toplevel") || cwd;

// Session state is local to one computer and ignored by git.
const stateDir = (root) => join(root, ".claude", "state");
const safe = (id) => String(id || "unknown").replace(/[^\w-]/g, "").slice(0, 80) || "unknown";

export function loadState(root, id) {
  try {
    return JSON.parse(readFileSync(join(stateDir(root), `${safe(id)}.json`), "utf8"));
  } catch {
    return null;
  }
}

export function saveState(root, id, value) {
  try {
    mkdirSync(stateDir(root), { recursive: true });
    writeFileSync(join(stateDir(root), `${safe(id)}.json`), JSON.stringify(value));
  } catch {
    /* a read-only checkout must not break the session */
  }
}

export function allStates(root) {
  const dir = stateDir(root);
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    .filter((f) => f.endsWith(".json"))
    .map((f) => {
      try {
        return { id: f.slice(0, -5), ...JSON.parse(readFileSync(join(dir, f), "utf8")) };
      } catch {
        return null;
      }
    })
    .filter(Boolean);
}

export const mtime = (file) => {
  try {
    return statSync(file).mtimeMs;
  } catch {
    return 0;
  }
};

const LOG = /^documentation\/history\//;
const NOT_WORK = /^(documentation\/(history|state)\/|tasks\/BOARD\.md|\.claude\/state\/|\.codegraph\/)/;

// What this session changed: uncommitted files plus files of commits made since it started.
export function sessionWork(root, state) {
  const files = new Set();
  const status = git(root, "status", "--porcelain=v1", "-z", "--untracked-files=all");
  const parts = status.split("\0").filter(Boolean);
  for (let i = 0; i < parts.length; i++) {
    const code = parts[i].slice(0, 2);
    files.add(parts[i].slice(3));
    if (/[RC]/.test(code)) i++; // the next entry is the old name
  }
  const known = new Set(state?.dirtyAtStart || []);
  const since = state?.startedAt || Date.now();
  const touched = [...files].filter((f) => !known.has(f) || mtime(join(root, f)) >= since);
  const committed = state?.head
    ? git(root, "log", `--since=${new Date(since).toISOString()}`, "--name-only", "--format=", `${state.head}..HEAD`)
        .split("\n")
        .filter(Boolean)
    : [];
  const all = [...new Set([...touched, ...committed])];
  return {
    work: all.filter((f) => !NOT_WORK.test(f)),
    log: all.filter((f) => LOG.test(f)),
  };
}

export const newest = (root, files) => files.reduce((m, f) => Math.max(m, mtime(join(root, f))), 0);
