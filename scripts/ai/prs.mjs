#!/usr/bin/env node
// Open pull requests in a few lines, and a dry run of merging them one after another.
//   node scripts/ai/prs.mjs                 number, author, base, checks, conflicts
//   node scripts/ai/prs.mjs --train         simulate the order in tasks/merge-order.txt; changes no branch and no file
//   node scripts/ai/prs.mjs --train 69 43   simulate this order
// Reads GitHub through the gh command and never writes to it.
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const sh = (cmd, args) => execFileSync(cmd, args, { cwd: root, encoding: "utf8", maxBuffer: 64 * 1024 * 1024, stdio: ["ignore", "pipe", "pipe"] }).trim();
const git = (...a) => {
  const r = spawnSync("git", ["-C", root, ...a], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, out: (r.stdout || "").trim(), err: (r.stderr || "").trim() };
};

const args = process.argv.slice(2);
const train = args.indexOf("--train");
const list = JSON.parse(sh("gh", ["pr", "list", "--state", "open", "--limit", "100", "--json", "number,title,author,headRefName,baseRefName,isDraft,mergeable,statusCheckRollup,reviewDecision,updatedAt"]));
const checks = (p) => {
  const c = (p.statusCheckRollup || []).map((x) => (x.conclusion || x.state || "").toUpperCase());
  if (!c.length) return "none";
  if (c.some((x) => ["FAILURE", "ERROR", "TIMED_OUT", "CANCELLED"].includes(x))) return "red";
  if (c.some((x) => ["", "PENDING", "IN_PROGRESS", "QUEUED"].includes(x))) return "running";
  return "green";
};

if (train < 0) {
  const w = (s, n) => String(s).padEnd(n).slice(0, n);
  console.log(`${w("PR", 5)}${w("author", 12)}${w("base", 28)}${w("checks", 8)}${w("merge", 13)}${w("updated", 11)}title`);
  for (const p of list.sort((a, b) => a.number - b.number))
    console.log(`${w("#" + p.number, 5)}${w(p.author.login, 12)}${w(p.baseRefName, 28)}${w(checks(p), 8)}${w(p.isDraft ? "draft" : p.mergeable.toLowerCase(), 13)}${w(p.updatedAt.slice(0, 10), 11)}${p.title.slice(0, 80)}`);
  console.log(`${list.length} open`);
  process.exit(0);
}

const file = join(root, "tasks/merge-order.txt");
const order = args.slice(train + 1).length
  ? args.slice(train + 1)
  : existsSync(file)
    ? readFileSync(file, "utf8").split("\n").map((l) => l.replace(/#(?!\d).*$/, "").trim()).filter(Boolean)
    : [];
if (!order.length) {
  console.error("No order given and tasks/merge-order.txt is missing.");
  process.exit(2);
}
git("fetch", "--quiet", "origin");
let cur = git("rev-parse", "origin/main").out;
let conflicts = 0;
for (const item of order) {
  const n = Number(item.replace(/^#/, "").split(/\s/)[0]);
  const p = list.find((x) => x.number === n);
  if (!p) { console.log(`#${n}  not open (merged or closed)`); continue; }
  const tip = git("rev-parse", `origin/${p.headRefName}`).out;
  if (git("merge-base", "--is-ancestor", tip, cur).ok) { console.log(`#${n}  already contained in the previous ones`); continue; }
  const m = spawnSync("git", ["-C", root, "merge-tree", "--write-tree", "--name-only", cur, tip], { encoding: "utf8", maxBuffer: 64 * 1024 * 1024 });
  const lines = m.stdout.split("\n");
  const files = [];
  if (m.status !== 0) for (const l of lines.slice(1)) { if (!l.trim()) break; files.push(l); }
  if (files.length) conflicts++;
  console.log(`#${n}  ${files.length ? "CONFLICT " + files.join(", ") : "clean"}  ${p.title.slice(0, 60)}`);
  // go on from the merged tree, conflict markers included, so that later steps are still checked
  cur = git("-c", "user.name=dry-run", "-c", "user.email=dry-run@localhost", "commit-tree", lines[0], "-p", cur, "-p", tip, "-m", "dry run").out;
}
console.log(conflicts ? `${conflicts} pull request(s) need a manual merge in this order` : "every step merges cleanly");
