// PreCompact: stdout becomes instructions for the summary.
process.stdout.write(
  [
    "Keep in the summary: the task id and its acceptance criteria, the branch, every file changed and why, decisions with their reasons,",
    "commands that were run with their real result, tests that still fail, open questions for the user, and the next step.",
    "Drop: file contents that can be read again, long logs, exploration that led nowhere (one line on what was ruled out is enough).",
    "Rules that always hold: no AI attribution in commits or pull requests, no pull request or merge without the user's yes, answer the user in Russian.",
  ].join("\n"),
);
