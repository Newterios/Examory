// PostToolUse on Edit and Write: formats the one file that changed, only with tools that are already installed.
import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join, resolve, sep } from "node:path";
import { readInput, rootOf } from "./lib.mjs";

const input = readInput();
const file = input.tool_input?.file_path && resolve(input.cwd || ".", input.tool_input.file_path);
if (!file || !existsSync(file)) process.exit(0);
const root = rootOf(dirname(file));
if (!file.startsWith(root + sep)) process.exit(0);
// Third-party skills are pinned by hash and frozen research files must stay byte-identical.
const rel = file.slice(root.length + 1).split(sep).join("/");
if (/^(\.agents\/(library|skills)\/|docs\/11_paper\/|ml\/experiments\/inflation\/results\/|ml\/anomaly\/)/.test(rel)) process.exit(0);

const run = (cmd, args) => {
  try {
    execFileSync(cmd, args, { stdio: "ignore", timeout: 15000, cwd: root });
  } catch {
    /* formatting is a convenience: a missing tool or a syntax error is reported by the checks, not here */
  }
};
if (rel.endsWith(".go")) run("gofmt", ["-w", file]);
else if (rel.endsWith(".py")) run("ruff", ["format", "--quiet", file]);
else if (/^web\/.*\.(ts|tsx|js|jsx|css|json|md)$/.test(rel)) {
  const prettier = join(root, "web", "node_modules", "prettier", "bin", "prettier.cjs");
  if (existsSync(prettier)) run(process.execPath, [prettier, "--write", "--log-level=error", file]);
}
