#!/usr/bin/env node
// One-time setup of a clone for people and AI tools: node scripts/ai/setup.mjs
import { execFileSync } from "node:child_process";
import { chmodSync, existsSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const run = (cmd, args) => {
  try {
    return execFileSync(cmd, args, { cwd: root, encoding: "utf8", stdio: ["ignore", "pipe", "pipe"], shell: process.platform === "win32" }).trim();
  } catch {
    return null;
  }
};
const line = (ok, what, hint = "") => console.log(`${ok ? "ok   " : "todo "} ${what}${ok || !hint ? "" : `  ->  ${hint}`}`);

if (process.platform !== "win32") for (const f of readdirSync(join(root, ".githooks"))) chmodSync(join(root, ".githooks", f), 0o755);
run("git", ["config", "core.hooksPath", ".githooks"]);
line(run("git", ["config", "--get", "core.hooksPath"]) === ".githooks", "git hooks on: AI co-author lines are removed, secrets and pushes to main are stopped");
console.log("     " + (run(process.execPath, ["scripts/ai/skills.mjs", "sync"]) || "skills could not be copied"));

const major = Number(process.versions.node.split(".")[0]);
line(major >= 22, `Node ${process.versions.node}`, "Node 22 or newer");
const tools = [
  ["go", ["version"], "Go, the version pinned in services/*/go.mod is downloaded by itself"],
  ["python3", ["--version"], "Python 3.12 for ml/"],
  ["docker", ["--version"], "Docker for integration tests"],
  ["gh", ["--version"], "GitHub CLI"],
  ["uv", ["--version"], "optional: fast Python environments"],
  ["ruff", ["--version"], "optional: formats Python after edits"],
  ["gitleaks", ["version"], "optional: deeper secret scan before a commit"],
];
for (const [cmd, args, hint] of tools) {
  const v = run(cmd, args);
  line(Boolean(v), v ? v.split("\n")[0] : cmd, hint);
}
line(existsSync(join(root, "documentation/state/NOW.md")), "project state: documentation/state/NOW.md");
console.log("\nStart with AGENTS.md. Claude Code reads CLAUDE.md, which imports it. Tasks: tasks/BOARD.md");
