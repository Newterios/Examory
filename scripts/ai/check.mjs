#!/usr/bin/env node
// Keeps the workspace honest: links resolve, the board matches the cards, always-loaded files stay small.
//   node scripts/ai/check.mjs
// Commit messages are checked by .githooks/check-messages origin/main..HEAD
import { existsSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { frontmatter } from "./skills.mjs";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const errors = [];
const notes = [];
const fail = (m) => errors.push(m);
const text = (p) => readFileSync(join(root, p), "utf8");
const has = (p) => existsSync(join(root, p));

function md(dir) {
  if (!has(dir)) return [];
  return readdirSync(join(root, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? md(`${dir}/${e.name}`) : e.name.endsWith(".md") ? [`${dir}/${e.name}`] : []));
}

function links(file) {
  const body = text(file).replace(/```[\s\S]*?```/g, "").replace(/`[^`\n]*`/g, "");
  for (const m of body.matchAll(/\]\(\s*<?([^)>\s]+)>?(?:\s+"[^"]*")?\s*\)/g)) {
    const href = m[1];
    if (/^([a-z][a-z+.-]*:|#|\/\/)/i.test(href)) continue;
    const target = decodeURIComponent(href.split("#")[0]);
    if (target && !existsSync(resolve(root, dirname(file), target))) fail(`${file}: broken link ${href}`);
  }
}

function size(file, maxLines, maxChars) {
  if (!has(file)) return fail(`${file} is missing`);
  const t = text(file);
  const n = t.split("\n").length;
  if (n > maxLines || t.length > maxChars) fail(`${file}: ${n} lines, ${t.length} characters; the limit is ${maxLines} lines and ${maxChars} characters because it is loaded into every session`);
}

function board() {
  const rows = new Map();
  const STATUS = ["todo", "doing", "review", "blocked", "done", "later"];
  const OWNERS = ["Aitbek", "Syrym", "Yerdaulet", "all"];
  for (const l of text("tasks/BOARD.md").split("\n")) {
    const m = l.match(/^\|\s*\[(T-\d{3})\]\(([^)]+)\)\s*\|([^|]*)\|([^|]*)\|([^|]*)\|([^|]*)\|/);
    if (!m) { if (/^\|\s*\[?T-\d/.test(l)) fail(`tasks/BOARD.md: row not understood: ${l.slice(0, 90)}`); continue; }
    const [, id, file, title, owner, status, deps] = m.map((x) => x.trim());
    if (rows.has(id)) fail(`tasks/BOARD.md: ${id} twice`);
    rows.set(id, { file, title, owner, status, deps: deps.match(/T-\d{3}/g) || [] });
    if (!STATUS.includes(status)) fail(`tasks/BOARD.md: ${id} has status "${status}", allowed: ${STATUS.join(", ")}`);
    if (!OWNERS.includes(owner)) fail(`tasks/BOARD.md: ${id} has owner "${owner}"`);
  }
  const cards = md("tasks").filter((f) => /\/T-\d{3}[\w-]*\.md$/.test(f));
  for (const c of cards) {
    const id = c.match(/T-\d{3}/)[0];
    if (!rows.has(id)) fail(`${c}: not on the board`);
    else if (resolve(root, "tasks", rows.get(id).file) !== join(root, c)) fail(`tasks/BOARD.md: ${id} links to ${rows.get(id).file}, the card is ${c}`);
    const t = text(c);
    for (const h of ["## Goal", "## Done when"]) if (!t.includes(h)) fail(`${c}: section "${h}" is missing`);
  }
  for (const [id, r] of rows) for (const d of r.deps) if (!rows.has(d)) fail(`tasks/BOARD.md: ${id} depends on unknown ${d}`);
  const seen = new Map();
  const visit = (id, path) => {
    if (seen.get(id) === 2) return;
    if (seen.get(id) === 1) return fail(`tasks: circular dependency ${[...path, id].join(" -> ")}`);
    seen.set(id, 1);
    for (const d of rows.get(id)?.deps || []) if (rows.has(d)) visit(d, [...path, id]);
    seen.set(id, 2);
  };
  for (const id of rows.keys()) visit(id, []);
  notes.push(`${rows.size} tasks`);
}

function state() {
  const now = has("documentation/state/NOW.md") ? text("documentation/state/NOW.md") : "";
  const block = now.match(/<!-- session:start -->([\s\S]*?)<!-- session:end -->/);
  if (!block) return fail("documentation/state/NOW.md: the session:start and session:end markers are missing");
  const n = block[1].trim().split("\n").length;
  if (n > 40 || block[1].length > 3500) fail(`documentation/state/NOW.md: the block shown at session start has ${n} lines, ${block[1].length} characters; keep it under 40 lines and 3500 characters`);
  const index = has("documentation/history/INDEX.md") ? text("documentation/history/INDEX.md") : "";
  for (const f of md("documentation/history")) {
    if (/\/(INDEX|TEMPLATE)\.md$/.test(f)) continue;
    if (!index.includes(relative("documentation/history", f).split("\\").join("/"))) fail(`${f}: not listed in documentation/history/INDEX.md`);
  }
}

function services() {
  if (!has("services")) return;
  for (const e of readdirSync(join(root, "services"), { withFileTypes: true })) {
    if (!e.isDirectory() || !has(`services/${e.name}/go.mod`)) continue;
    if (!has(`documentation/architecture/services/${e.name}.md`)) fail(`services/${e.name}: no page documentation/architecture/services/${e.name}.md (use the new-service skill)`);
  }
}

function skills() {
  const base = join(root, ".agents/skills");
  if (!existsSync(base)) return fail(".agents/skills is missing");
  let chars = 0;
  let count = 0;
  for (const n of readdirSync(base)) {
    if (!statSync(join(base, n)).isDirectory()) continue;
    const fm = frontmatter(join(base, n));
    if (!fm) { fail(`.agents/skills/${n}: no SKILL.md`); continue; }
    count++;
    chars += n.length + (fm.description || "").length;
    if (!existsSync(join(root, ".claude/skills", n, "SKILL.md"))) fail(`.claude/skills/${n} is missing: node scripts/ai/skills.mjs sync`);
  }
  if (chars > 9000) fail(`the names and descriptions of ${count} visible skills take ${chars} characters in every session; keep them under 9000 or move some to .agents/library`);
  notes.push(`${count} visible skills, ${chars} characters in every session`);
}

{
  size("AGENTS.md", 150, 9500);
  size("CLAUDE.md", 60, 4000);
  for (const f of ["AGENTS.md", "CLAUDE.md", "README.md", ...md("documentation"), ...md("tasks"), ...md(".agents/skills")]) if (has(f)) links(f);
  state();
  board();
  services();
  skills();
}
for (const e of errors) console.log("FAIL  " + e);
console.log(errors.length ? `${errors.length} problem(s)` : `ok${notes.length ? ": " + notes.join("; ") : ""}`);
process.exit(errors.length ? 1 : 0);
