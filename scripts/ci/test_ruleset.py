"""The required checks of main and the CI jobs must name each other.

A renamed job leaves its old name pending for ever and blocks every pull
request. GitHub reports a job that did not run because of `if` or `needs` as
passed, so a required job may have neither.
"""

from __future__ import annotations

import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
WORKFLOWS = ROOT / ".github" / "workflows"
RULESET = ROOT / ".github" / "rulesets" / "main.json"


def jobs(text: str) -> dict[str, dict[str, str]]:
    """Return the scalar keys of each job. Expects two-space YAML indentation."""
    found: dict[str, dict[str, str]] = {}
    current = ""
    inside = False
    for line in text.splitlines():
        if re.match(r"\S", line):
            inside = line.startswith("jobs:")
            continue
        if not inside:
            continue
        if match := re.match(r"  ([\w-]+):\s*$", line):
            current = match.group(1)
            found[current] = {}
        elif current and (match := re.match(r"    ([\w-]+):\s*(.*)$", line)):
            found[current][match.group(1)] = match.group(2).strip("\"' ")
    return found


def triggers(text: str) -> str:
    match = re.search(r"^on:\n(.*?)^\S", text, re.DOTALL | re.MULTILINE)
    return match.group(1) if match else ""


class RulesetTest(unittest.TestCase):
    def setUp(self) -> None:
        rules = json.loads(RULESET.read_text(encoding="utf-8"))["rules"]
        checks = next(r for r in rules if r["type"] == "required_status_checks")
        self.required = [c["context"] for c in checks["parameters"]["required_status_checks"]]
        self.workflows = {p.name: p.read_text(encoding="utf-8") for p in sorted(WORKFLOWS.glob("*.yml"))}
        self.jobs = [
            (name, job_id, keys) for name, text in self.workflows.items() for job_id, keys in jobs(text).items()
        ]

    def test_required_checks_are_the_jobs_of_the_workflows(self) -> None:
        self.assertEqual(sorted(self.required), sorted(keys.get("name", job_id) for _, job_id, keys in self.jobs))

    def test_no_required_job_can_be_skipped(self) -> None:
        for workflow, job_id, keys in self.jobs:
            with self.subTest(workflow=workflow, job=job_id):
                self.assertNotIn("if", keys)
                self.assertNotIn("needs", keys)
        for workflow, text in self.workflows.items():
            with self.subTest(workflow=workflow):
                self.assertIn("pull_request:", triggers(text))
                self.assertNotRegex(triggers(text), r"paths(-ignore)?:")


if __name__ == "__main__":
    unittest.main()
