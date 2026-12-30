#!/usr/bin/env node
// Runs a noisy command, keeps the whole log on disk and prints only what matters. The exit code is unchanged.
//   node scripts/ai/quiet.mjs make check
//   node scripts/ai/quiet.mjs --tail 40 docker compose build
import { spawn, execFileSync } from "node:child_process";
import { createWriteStream, mkdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";

const args = process.argv.slice(2);
let tail = 25;
if (args[0] === "--tail") tail = Number(args.splice(0, 2)[1]) || tail;
if (args[0] === "--") args.shift();
if (!args.length) {
  console.error("usage: node scripts/ai/quiet.mjs [--tail N] <command> [arguments]");
  process.exit(2);
}
let root = process.cwd();
try {
  root = execFileSync("git", ["rev-parse", "--show-toplevel"], { encoding: "utf8", stdio: ["ignore", "pipe", "ignore"] }).trim();
} catch { /* outside a repository the log goes to the current folder */ }
const dir = join(root, ".cache", "logs");
mkdirSync(dir, { recursive: true });
const file = join(dir, `${new Date().toISOString().replace(/[:.]/g, "-")}-${args.slice(0, 2).join("-").replace(/[^\w-]+/g, "_").slice(0, 40)}.log`);
const log = createWriteStream(file);
const started = Date.now();
const child = spawn(args[0], args.slice(1), { stdio: ["inherit", "pipe", "pipe"], shell: process.platform === "win32" });
child.stdout.pipe(log, { end: false });
child.stderr.pipe(log, { end: false });
child.on("error", (e) => {
  console.error(String(e.message));
  process.exit(127);
});
child.on("close", (code, signal) => {
  log.end(() => {
    const lines = readFileSync(file, "utf8").replace(/\u001b\[[0-9;?]*[A-Za-z]/g, "").split(/\r?\n/);
    if (lines.at(-1) === "") lines.pop();
    const rc = code ?? 1;
    const hot = /(^|\W)(FAIL(ED|URE)?|ERROR|Error:|error\[|error:|panic:|fatal:|Traceback|AssertionError|DATA RACE|undefined:|Vulnerability #|not ok|✗|✕|×)/;
    const keep = new Set();
    if (rc !== 0) {
      let blocks = 0;
      lines.forEach((l, i) => {
        if (hot.test(l) && blocks < 40) {
          blocks++;
          for (let j = Math.max(0, i - 2); j <= Math.min(lines.length - 1, i + 6); j++) keep.add(j);
        }
      });
    }
    for (let i = Math.max(0, lines.length - tail); i < lines.length; i++) keep.add(i);
    let prev = -1;
    for (const i of [...keep].sort((a, b) => a - b)) {
      if (i > prev + 1) console.log(`  [... ${i - prev - 1} lines ...]`);
      console.log(lines[i].slice(0, 400));
      prev = i;
    }
    const skips = lines.filter((l) => /^\s*(--- SKIP|SKIP|skipped|.*\bskipped\b)/i.test(l)).length;
    console.log(`\nexit ${rc}${signal ? ` (${signal})` : ""}, ${((Date.now() - started) / 1000).toFixed(1)} s, ${lines.length} lines${skips ? `, ${skips} mention skipped tests` : ""}. Full log: ${relative(process.cwd(), file) || file}`);
    process.exit(rc);
  });
});
