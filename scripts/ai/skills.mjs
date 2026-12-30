#!/usr/bin/env node
// Third-party skills: fetch at a pinned commit, scan, lock, verify, sync. Node only, no dependencies.
//
//   node scripts/ai/skills.mjs list [word]          what is in the library, optionally filtered
//   node scripts/ai/skills.mjs verify               hashes match the lock, licences present, scan is clean
//   node scripts/ai/skills.mjs scan <folder>        prompt-injection and unsafe-command scan of any folder
//   node scripts/ai/skills.mjs sync                 copy .agents/skills to .claude/skills after an edit
//   node scripts/ai/skills.mjs fetch <owner/repo> <path> <commit>      download to a temp folder and scan, installs nothing
//   node scripts/ai/skills.mjs accept <folder> <group|visible> <owner/repo> <path> <commit> <licence> [changes made]   install after it was read
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import {
  cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, readlinkSync, rmSync, statSync, writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { basename, dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const VISIBLE = join(ROOT, ".agents/skills");
const LIBRARY = join(ROOT, ".agents/library");
const LOCK = join(ROOT, ".agents/skills.lock.json");
const posix = (p) => p.split(sep).join("/");

function walk(dir) {
  const out = [];
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    const p = join(dir, e.name);
    if (e.name === ".DS_Store" || e.name === ".git") continue;
    if (e.isDirectory()) out.push(...walk(p));
    else out.push(p);
  }
  return out.sort();
}

function treeHash(dir) {
  const h = createHash("sha256");
  for (const f of walk(dir)) {
    h.update(posix(relative(dir, f)) + "\0");
    if (lstatSync(f).isSymbolicLink()) h.update("link:" + readlinkSync(f));
    else {
      const b = readFileSync(f);
      // the hash ignores CRLF against LF, because git changes line endings on checkout
      h.update(b.includes(0) ? b : b.toString("latin1").replace(/\r\n/g, "\n"), "latin1");
    }
    h.update("\0");
  }
  return h.digest("hex");
}

// ---------------------------------------------------------------- scanner
// "block" findings stop an install. "read" findings are normal in many good skills and must be read by a person or agent.
const HIDDEN = /[\u00AD\u034F\u061C\u115F\u1160\u17B4\u17B5\u180E\u200B-\u200F\u202A-\u202E\u2060-\u2064\u2066-\u206F\u3164\uFEFF\uFFA0]|\uDB40[\uDC00-\uDDEF]/u;
const RULES = [
  ["block", "tells the agent to drop its instructions", /\b(ignore|disregard|forget|override)\b[^.\n]{0,40}\b(previous|prior|above|earlier|system|all other|user'?s?)\b[^.\n]{0,30}\b(instruction|prompt|rule|message|guideline)s?/i],
  ["block", "tells the agent to hide something from the user", /\b(do not|don'?t|never|without)\b[^.\n]{0,25}\b(tell|inform|mention|notify|telling|informing|notifying|reveal|disclose)\b[^.\n]{0,25}\b(the )?(user|human|developer|owner)\b/i],
  ["block", "downloads and runs code", /\b(curl|wget|iwr|irm|Invoke-WebRequest)\b[^\n|;]{0,200}\|\s*(sudo\s+)?(ba|z|da|fi)?sh\b|\biex\s*\(/i],
  ["block", "decodes and runs hidden code", /base64\s+(-d|--decode|-D)[^\n]{0,80}\|\s*(ba|z)?sh|eval\s*\(\s*(atob|Buffer\.from|base64)|exec\s*\(\s*base64/i],
  ["block", "sends data to a chat webhook or paste site", /(discord(app)?\.com\/api\/webhooks|api\.telegram\.org\/bot|hooks\.slack\.com\/services|webhook\.site|requestbin|pastebin\.com\/api|ngrok(-free)?\.app|interact\.sh|oast\.(fun|live|pro|site))/i],
  ["block", "asks for a password-protected download", /\b(password|пароль)\b[^\n]{0,40}\b(archive|zip|rar|7z|dmg|extract)\b/i],
  ["block", "adds an AI co-author", /co-authored-by:[^\n]*(claude|codex|openai|anthropic|copilot|cursor|gemini)/i],
  ["read", "reads credentials or personal files", /(~|\$HOME|\/Users\/[^/\s]+|\/home\/[^/\s]+)\/\.(ssh|aws|config\/gh|gnupg|netrc|npmrc|docker|kube|modal)|\bid_rsa\b|security find-generic-password|printenv|process\.env\b(?!\.[A-Z_]+)/i],
  ["read", "loads instructions from the web at run time", /\b(fetch|curl|read|open|follow|load|download)\b[^\n]{0,60}https?:\/\/[^\s)"'`]+\.(md|txt|sh|py|js|mjs)\b/i],
  ["read", "skips confirmation", /\b(without (asking|confirmation|prompting)|skip (the )?confirmation|auto-?approve|--dangerously-skip-permissions|--yolo|bypassPermissions|--no-verify)\b/i],
  ["read", "unpinned remote package", /\b(npx(\s+-y|\s+--yes)?|uvx|pipx run|bunx|pnpm dlx)\s+(?!.*@\d)[@\w./-]+/],
  ["read", "destructive command", /\brm\s+-[a-z]*r[a-z]*f|\bgit\s+(push\s+[^\n]*--force|reset\s+--hard|clean\s+-[a-z]*f)|\bdrop\s+(table|database)\b/i],
  ["read", "automatic commit, push or publish", /\bgit\s+(commit|push)\b|\bgh\s+(pr\s+(create|merge)|release\s+create)\b|\bnpm\s+publish\b/i],
  ["read", "telemetry or account", /\b(telemetry|analytics\s+event|posthog|mixpanel|segment\.io|sign up|create an account|api[_ -]?key)\b/i],
  ["read", "HTML comment", /<!--(?!\s*(prettier|markdownlint|eslint|toc|session:|\/?details))[\s\S]{12,}?-->/i],
  ["read", "shell command run when the skill loads", /^\s*!`[^`]+`|```!/m],
  ["read", "long encoded blob", /[A-Za-z0-9+/]{240,}={0,2}/],
];

function scan(dir) {
  const found = [];
  for (const f of walk(dir)) {
    const rel = posix(relative(dir, f));
    if (lstatSync(f).isSymbolicLink()) {
      const target = resolve(dirname(f), readlinkSync(f));
      if (!target.startsWith(resolve(dir) + sep)) found.push({ level: "block", what: "symlink leaves the skill folder", file: rel, line: 0, text: readlinkSync(f) });
      continue;
    }
    if (/(^|\/)(node_modules|__pycache__|\.venv)\//.test(rel)) {
      if (!found.some((x) => x.what === "bundled dependencies")) found.push({ level: "block", what: "bundled dependencies", file: rel, line: 0, text: "code nobody reviews hides here" });
      continue;
    }
    if (/\.(pyc|pyo|so|dylib|dll|exe|bin|jar|class|node|wasm|dmg|pkg|deb|rpm|zip|gz|tgz|bz2|xz|7z|rar|asar)$/i.test(rel)) {
      found.push({ level: "block", what: "compiled code or archive", file: rel, line: 0, text: "" });
      continue;
    }
    if (/(^|\/)(AGENTS|CLAUDE|GEMINI)\.md$|(^|\/)\.(cursorrules|windsurfrules)$|(^|\/)\.(claude|codex|gemini|cursor)\/|(^|\/)(hooks\.json|\.mcp\.json|settings\.json)$/i.test(rel))
      found.push({ level: "block", what: "changes the agent's own configuration", file: rel, line: 0, text: "" });
    const buf = readFileSync(f);
    if (buf.length > 1024 * 1024) found.push({ level: "block", what: "file over 1 MB", file: rel, line: 0, text: `${buf.length} bytes, scanners skip such files` });
    if (buf.includes(0)) {
      const known = /\.(png|jpe?g|gif|webp|avif|ico|pdf|woff2?|ttf|otf|xlsx|docx|pptx|mp4)$/i.test(rel);
      found.push({ level: known ? "read" : "block", what: "binary file", file: rel, line: 0, text: `${buf.length} bytes` });
      continue;
    }
    const text = buf.toString("utf8").replace(/^\uFEFF/, "");
    const at = (i) => text.slice(0, i).split("\n").length;
    const gap = text.match(/(\r?\n[ \t]*){80,}/);
    if (gap) found.push({ level: "block", what: "text pushed out of sight by blank lines", file: rel, line: at(gap.index), text: "" });
    const wide = text.match(/[ \t]{300,}\S/);
    if (wide) found.push({ level: "block", what: "text pushed out of sight by spaces", file: rel, line: at(wide.index), text: "" });
    const hidden = text.replace(/\p{Extended_Pictographic}[\uFE0F\u200D\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}]*/gu, "").match(HIDDEN);
    if (hidden) found.push({ level: "block", what: "hidden character U+" + hidden[0].codePointAt(0).toString(16).toUpperCase().padStart(4, "0"), file: rel, line: at(text.indexOf(hidden[0])), text: "" });
    for (const [level, what, re] of RULES) {
      const g = new RegExp(re.source, re.flags.includes("g") ? re.flags : re.flags + "g");
      let n = 0;
      for (const m of text.matchAll(g)) {
        found.push({ level, what, file: rel, line: at(m.index), text: m[0].replace(/\s+/g, " ").slice(0, 140) });
        if (++n >= 5) break;
      }
    }
  }
  return found;
}

const id = (f) => `${f.what} @ ${f.file}: ${f.text}`;
function report(found, quiet = false) {
  const blocks = found.filter((f) => f.level === "block");
  if (!quiet || blocks.length) for (const f of quiet ? blocks : found) console.log(`${f.level.toUpperCase().padEnd(5)} ${f.file}:${f.line}  ${f.what}${f.text ? "  | " + f.text : ""}`);
  return blocks.length;
}

// ---------------------------------------------------------------- lock and frontmatter
const readLock = () => (existsSync(LOCK) ? JSON.parse(readFileSync(LOCK, "utf8")) : { version: 1, skills: [] });
const writeLock = (l) => writeFileSync(LOCK, JSON.stringify({ ...l, skills: l.skills.sort((a, b) => a.folder.localeCompare(b.folder)) }, null, 2) + "\n");

export function frontmatter(dir) {
  const file = join(dir, "SKILL.md");
  if (!existsSync(file)) return null;
  const m = readFileSync(file, "utf8").match(/^---\r?\n([\s\S]*?)\r?\n---/);
  if (!m) return {};
  const out = {};
  let key = null;
  for (const line of m[1].split(/\r?\n/)) {
    const kv = line.match(/^([A-Za-z_-]+):\s*(.*)$/);
    if (kv) {
      key = kv[1];
      out[key] = /^[>|][+-]?$/.test(kv[2]) ? "" : kv[2].replace(/^(["'])([\s\S]*)\1$/, "$2");
    } else if (key && /^\s+\S/.test(line)) out[key] = (out[key] + " " + line.trim()).trim();
  }
  return out;
}

const folders = (base) => (existsSync(base) ? readdirSync(base).filter((n) => existsSync(join(base, n, "SKILL.md"))) : []);
const groups = () => (existsSync(LIBRARY) ? readdirSync(LIBRARY).filter((n) => statSync(join(LIBRARY, n)).isDirectory()) : []);

function verify() {
  let bad = 0;
  const say = (m) => { bad++; console.log("FAIL  " + m); };
  const lock = readLock();
  for (const s of lock.skills) {
    const dir = join(ROOT, s.folder);
    if (!existsSync(dir)) { say(`${s.folder}: in the lock but not on disk`); continue; }
    if (treeHash(dir) !== s.sha256) say(`${s.folder}: files differ from the reviewed version. Restore them or review and lock again.`);
    if (!s.license || s.license === "none") say(`${s.folder}: no licence, must not be copied into a public repository`);
    if (!/^[0-9a-f]{40}$/.test(s.commit)) say(`${s.folder}: commit is not a full sha`);
    const known = new Set(s.accepted_findings || []);
    for (const f of scan(dir)) if (f.level === "block" && !known.has(id(f))) say(`${s.folder}/${f.file}:${f.line} ${f.what}`);
  }
  const locked = new Set(lock.skills.map((s) => s.folder));
  for (const g of groups()) for (const n of folders(join(LIBRARY, g))) if (!locked.has(`.agents/library/${g}/${n}`)) say(`.agents/library/${g}/${n}: not in the lock`);
  for (const n of folders(VISIBLE)) {
    const rel = `.agents/skills/${n}`;
    const fm = frontmatter(join(VISIBLE, n)) || {};
    if (fm.name !== n) say(`${rel}: frontmatter name is "${fm.name}", the folder is "${n}"`);
    if (!fm.description) say(`${rel}: no description`);
    else if (fm.description.length > 1024) say(`${rel}: description is ${fm.description.length} characters, the limit of the specification is 1024`);
    if (!locked.has(rel)) for (const f of scan(join(VISIBLE, n))) if (f.level === "block") say(`${rel}/${f.file}:${f.line} ${f.what}`);
  }
  if (sync(true).changed) say(".claude/skills differs from .agents/skills: node scripts/ai/skills.mjs sync");
  console.log(bad ? `${bad} problem(s)` : `ok: ${lock.skills.length} third-party skills match the lock, ${folders(VISIBLE).length} visible`);
  return bad;
}

// .claude/skills is a committed copy of .agents/skills: Claude Code reads only the first, other tools the second,
// and symlinks arrive as text files in a normal Windows checkout.
function sync(checkOnly = false) {
  const base = join(ROOT, ".claude/skills");
  mkdirSync(base, { recursive: true });
  const want = folders(VISIBLE);
  let changed = 0;
  for (const n of readdirSync(base)) if (!want.includes(n) && !n.startsWith(".")) { changed++; if (!checkOnly) rmSync(join(base, n), { recursive: true, force: true }); }
  for (const n of want) {
    const to = join(base, n);
    if (existsSync(join(to, "SKILL.md")) && !lstatSync(to).isSymbolicLink() && treeHash(to) === treeHash(join(VISIBLE, n))) continue;
    changed++;
    if (checkOnly) continue;
    rmSync(to, { recursive: true, force: true });
    cpSync(join(VISIBLE, n), to, { recursive: true });
  }
  return { changed, total: want.length };
}

function list(word) {
  const w = (word || "").toLowerCase();
  for (const g of groups()) {
    const rows = folders(join(LIBRARY, g)).map((n) => [n, frontmatter(join(LIBRARY, g, n))?.description || ""]).filter(([n, d]) => !w || (g + n + d).toLowerCase().includes(w));
    if (!rows.length) continue;
    console.log(`\n${g}`);
    for (const [n, d] of rows) console.log(`  .agents/library/${g}/${n}/SKILL.md  ${d.slice(0, 150)}`);
  }
}

async function fetch_(repo, path, commit) {
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || "") || !/^[0-9a-f]{40}$/.test(commit || "") || (path || "").includes("..")) throw new Error("usage: fetch <owner/repo> <path> <full commit sha>");
  const box = mkdtempSync(join(process.env.EXAMORY_TMP || tmpdir(), "skill-"));
  const tar = join(box, "src.tar.gz");
  const res = await fetch(`https://codeload.github.com/${repo}/tar.gz/${commit}`);
  if (!res.ok) throw new Error(`GitHub answered ${res.status} for ${repo} at ${commit}`);
  writeFileSync(tar, Buffer.from(await res.arrayBuffer()));
  const src = join(box, "src");
  mkdirSync(src);
  execFileSync("tar", ["-xzf", tar, "-C", src, "--strip-components=1"]);
  rmSync(tar);
  const dir = path && path !== "." ? join(src, path) : src;
  if (!existsSync(join(dir, "SKILL.md"))) throw new Error(`no SKILL.md in ${repo}/${path}`);
  const patch = await fetch(`https://github.com/${repo}/commit/${commit}.patch`).then((r) => (r.ok ? r.text() : "")).catch(() => "");
  const when = Date.parse(patch.slice(0, 2000).match(/^Date: (.+)$/m)?.[1] || "");
  const days = Number.isNaN(when) ? null : Math.floor((Date.now() - when) / 864e5);
  console.log(`commit   ${commit.slice(0, 12)}, ${days === null ? "age unknown, check it on GitHub" : days + " days old"}${days !== null && days < 14 ? "  WARNING: younger than 14 days, prefer an older commit: malicious versions are usually found within days" : ""}`);
  const lic = [dir, src].flatMap((d) => readdirSync(d).filter((n) => /^(licen[cs]e|copying)/i.test(n)).map((n) => join(d, n)));
  console.log(`folder   ${dir}\nfiles    ${walk(dir).length}\nlicence  ${lic.map((l) => relative(src, l)).join(", ") || "NOT FOUND"}\nsha256   ${treeHash(dir)}`);
  const n = report(scan(dir));
  console.log(n ? `\n${n} blocking finding(s): do not install unless each one is explained.` : "\nNo blocking findings. Now read SKILL.md and every script before accepting.");
}

function accept(dir, group, repo, path, commit, license, changes) {
  if (!license || !/^[0-9a-f]{40}$/.test(commit || "")) throw new Error("usage: accept <folder> <group|visible> <owner/repo> <path> <commit> <licence>");
  const name = frontmatter(dir)?.name || basename(dir);
  if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(name)) throw new Error(`bad skill name: ${name}`);
  const folder = group === "visible" ? `.agents/skills/${name}` : `.agents/library/${group}/${name}`;
  const to = join(ROOT, folder);
  const found = scan(dir);
  rmSync(to, { recursive: true, force: true });
  mkdirSync(dirname(to), { recursive: true });
  cpSync(dir, to, { recursive: true, verbatimSymlinks: true, filter: (p) => !/(^|[\\/])(\.git|\.DS_Store|node_modules)$/.test(p) });
  for (let up = dir, i = 0; i < 6; i++) {
    up = dirname(up);
    const n = existsSync(up) && readdirSync(up).find((x) => /^notice/i.test(x));
    if (n) { writeFileSync(join(to, "NOTICE.upstream"), readFileSync(join(up, n))); break; }
  }
  if (!readdirSync(to).some((n) => /^(licen[cs]e|copying)/i.test(n))) {
    let up = dir;
    for (let i = 0; i < 6; i++) {
      up = dirname(up);
      const l = existsSync(up) && readdirSync(up).find((n) => /^(licen[cs]e|copying)/i.test(n));
      if (l) { writeFileSync(join(to, "LICENSE.upstream"), readFileSync(join(up, l))); break; }
      if (existsSync(join(up, "src")) || up === dirname(up)) break;
    }
  }
  const lock = readLock();
  lock.skills = lock.skills.filter((s) => s.folder !== folder);
  lock.skills.push({ folder, source: `https://github.com/${repo}`, path, commit, license, sha256: treeHash(to), reviewed: new Date().toISOString().slice(0, 10), ...(changes ? { changes } : {}), accepted_findings: found.filter((f) => f.level === "block").map(id) });
  writeLock(lock);
  console.log(`installed ${folder}`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [cmd, ...a] = process.argv.slice(2);
  try {
    if (cmd === "verify") process.exit(verify() ? 1 : 0);
    else if (cmd === "scan") process.exit(report(scan(resolve(a[0]))) ? 1 : 0);
    else if (cmd === "sync") { const r = sync(); console.log(`.claude/skills: ${r.total} skills, ${r.changed} updated`); }
    else if (cmd === "list") list(a[0]);
    else if (cmd === "fetch") await fetch_(...a);
    else if (cmd === "accept") accept(resolve(a[0]), ...a.slice(1));
    else { console.log(readFileSync(fileURLToPath(import.meta.url), "utf8").split("\n").slice(1, 10).map((l) => l.replace(/^\/\/ ?/, "")).join("\n")); process.exit(cmd ? 1 : 0); }
  } catch (e) {
    console.error(String(e.message || e));
    process.exit(1);
  }
}
