"""Unit tests for scripts/ci/ml_tests.py."""

from __future__ import annotations

import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SCRIPT = Path(__file__).resolve().parent / "ml_tests.py"


class MlTestsRunnerTests(unittest.TestCase):
    def _write(self, root: Path, rel: str, content: str) -> Path:
        path = root / rel
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(content, encoding="utf-8")
        return path

    def test_fails_when_test_file_is_in_unknown_folder(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write(root, "ml/requirements.txt", "")
            self._write(
                root,
                "ml/unregistered/test_mystery.py",
                "import unittest\nclass T(unittest.TestCase):\n    def test_ok(self): pass\n",
            )
            proc = subprocess.run(
                [sys.executable, str(SCRIPT), "--root", str(root), "--dry-run"],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            self.assertIn("ml/unregistered/test_mystery.py", proc.stdout + proc.stderr)

    def test_groups_known_packages_and_runs_unittest(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write(root, "ml/requirements.txt", "")
            self._write(root, "ml/service/requirements.txt", "")
            self._write(
                root,
                "ml/tests/test_alpha.py",
                "import unittest\nclass A(unittest.TestCase):\n    def test_a(self): self.assertEqual(1, 1)\n",
            )
            self._write(
                root,
                "ml/moodle/test_beta.py",
                "import unittest\nclass B(unittest.TestCase):\n    def test_b(self): self.assertEqual(2, 2)\n",
            )
            self._write(
                root,
                "ml/replay/test_gamma.py",
                "import unittest\nclass C(unittest.TestCase):\n    def test_c(self): self.assertEqual(3, 3)\n",
            )
            proc = subprocess.run(
                [sys.executable, str(SCRIPT), "--root", str(root)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            combined = proc.stdout + proc.stderr
            self.assertIn("ml/tests", combined)
            self.assertIn("ml/moodle", combined)
            self.assertIn("ml/replay", combined)

    def test_propagates_unittest_failure(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write(root, "ml/requirements.txt", "")
            self._write(
                root,
                "ml/tests/test_fail.py",
                "import unittest\nclass F(unittest.TestCase):\n    def test_bad(self): self.fail('boom')\n",
            )
            proc = subprocess.run(
                [sys.executable, str(SCRIPT), "--root", str(root)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(proc.returncode, 0)
            self.assertIn("boom", proc.stdout + proc.stderr)

    def test_ignores_virtualenv_and_pycache_dirs(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write(root, "ml/requirements.txt", "")
            self._write(
                root,
                "ml/.venv/lib/test_ignored.py",
                "raise RuntimeError('should not be discovered')\n",
            )
            self._write(
                root,
                "ml/tests/test_ok.py",
                "import unittest\nclass O(unittest.TestCase):\n    def test_ok(self): pass\n",
            )
            proc = subprocess.run(
                [sys.executable, str(SCRIPT), "--root", str(root)],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertEqual(proc.returncode, 0, proc.stdout + proc.stderr)

    def test_fails_when_mapped_requirements_file_is_missing(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            root = Path(tmp)
            self._write(
                root,
                "ml/proctoring/test_detect.py",
                "import unittest\nclass P(unittest.TestCase):\n    def test_ok(self): pass\n",
            )
            proc = subprocess.run(
                [sys.executable, str(SCRIPT), "--root", str(root), "--dry-run"],
                capture_output=True,
                text=True,
                check=False,
            )
            self.assertNotEqual(proc.returncode, 0, proc.stdout + proc.stderr)
            self.assertIn("ml/proctoring/requirements.txt", proc.stdout + proc.stderr)


if __name__ == "__main__":
    unittest.main()
