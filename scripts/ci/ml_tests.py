#!/usr/bin/env python3
"""Discover and run every unittest suite under ml/.

Every test_*.py under ml/ must belong to a folder listed in PACKAGE_GROUPS so
new ML test packages cannot be silently skipped by CI.
"""

from __future__ import annotations

import argparse
import hashlib
import os
import subprocess
import sys
import venv
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path

IGNORED_DIRS = frozenset(
    {
        "__pycache__",
        ".git",
        ".mypy_cache",
        ".pytest_cache",
        ".ruff_cache",
        ".venv",
        "node_modules",
        "venv",
    }
)


@dataclass(frozen=True)
class TestGroup:
    requirements: str
    needs_postgres: bool = False
    note: str = ""


# Explicit table mapping each test directory under ml/ to its requirements file.
# Add new ML test directories here; any unmapped test_*.py fails the run.
PACKAGE_GROUPS: dict[str, TestGroup] = {
    "ml/tests": TestGroup(
        requirements="ml/requirements.txt",
        note="Core offline ML tests",
    ),
    "ml/service/tests": TestGroup(
        requirements="ml/service/requirements.txt",
        note="Anomaly scorer service (#31, #42)",
    ),
    "ml/replay": TestGroup(
        requirements="ml/service/requirements.txt",
        note="Simulator replay parity (#41; needs ml/service/requirements.txt)",
    ),
    "ml/moodle": TestGroup(
        requirements="ml/requirements.txt",
        note="Moodle export converter (#46)",
    ),
    "ml/experiments/behavior": TestGroup(
        requirements="ml/requirements.txt",
        note="Behaviour score-gain experiments (#51)",
    ),
    "ml/experiments/calibration_poc/tests": TestGroup(
        requirements="ml/requirements.txt",
        note="Rule calibration PoC (LMS-49)",
    ),
    "ml/integrity_service": TestGroup(
        requirements="ml/integrity_service/requirements.txt",
        needs_postgres=True,
        note="Text integrity worker (#48; durable tests need TEST_INTEGRITY_DATABASE_URL)",
    ),
    "ml/proctoring": TestGroup(
        requirements="ml/proctoring/requirements.txt",
        note="Face presence study (#45)",
    ),
}


def discover_test_files(root: Path) -> list[Path]:
    ml_dir = root / "ml"
    if not ml_dir.is_dir():
        return []
    found: list[Path] = []
    for dirpath, dirnames, filenames in os.walk(ml_dir):
        dirnames[:] = sorted(d for d in dirnames if d not in IGNORED_DIRS)
        for name in sorted(filenames):
            if name.startswith("test_") and name.endswith(".py"):
                found.append(Path(dirpath) / name)
    return found


def map_groups(root: Path, test_files: list[Path]) -> tuple[dict[str, list[Path]], list[str]]:
    grouped: dict[str, list[Path]] = defaultdict(list)
    unmapped: list[str] = []
    for path in test_files:
        rel_file = path.relative_to(root).as_posix()
        rel_dir = path.parent.relative_to(root).as_posix()
        if rel_dir in PACKAGE_GROUPS:
            grouped[rel_dir].append(path)
        else:
            unmapped.append(rel_file)
    return dict(sorted(grouped.items())), unmapped


def venv_python(venv_path: Path) -> Path:
    if os.name == "nt":
        return venv_path / "Scripts" / "python.exe"
    return venv_path / "bin" / "python"


def ensure_env_for_requirements(
    root: Path,
    req_rel: str,
    use_venv: bool,
    venv_root: Path,
) -> str:
    req_path = root / req_rel
    if not use_venv:
        subprocess.run(
            [sys.executable, "-m", "pip", "install", "-r", str(req_path)],
            check=True,
        )
        return sys.executable

    digest = hashlib.sha256(req_path.read_bytes()).hexdigest()[:12]
    slug = req_rel.replace("/", "_").replace(".", "_")
    target_venv = venv_root / f"{slug}_{digest}"
    py = venv_python(target_venv)
    if not py.exists():
        venv_root.mkdir(parents=True, exist_ok=True)
        venv.create(target_venv, with_pip=True)
    subprocess.run(
        [str(py), "-m", "pip", "install", "-r", str(req_path)],
        check=True,
    )
    return str(py)


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--root",
        type=Path,
        default=Path(__file__).resolve().parents[2],
        help="Repository root directory",
    )
    parser.add_argument(
        "--install",
        action="store_true",
        help="Install each active group's requirements before running unittest",
    )
    parser.add_argument(
        "--venv-dir",
        type=Path,
        default=None,
        help="Directory for isolated per-requirements virtual environments (used with --install when multiple requirements files are active)",
    )
    parser.add_argument(
        "--dry-run",
        action="store_true",
        help="Validate discovery and requirements mapping without running tests",
    )
    args = parser.parse_args(argv)
    root = args.root.resolve()

    test_files = discover_test_files(root)
    if not test_files:
        print("No test_*.py files found under ml/, skipping.")
        return 0

    grouped, unmapped = map_groups(root, test_files)
    if unmapped:
        print(
            "ERROR: Found test_*.py files under ml/ not listed in PACKAGE_GROUPS in scripts/ci/ml_tests.py:",
            file=sys.stderr,
        )
        for rel in unmapped:
            print(f"  - {rel}", file=sys.stderr)
        return 1

    missing_reqs: list[str] = []
    by_req: dict[str, list[str]] = defaultdict(list)
    for group_dir in grouped:
        req_rel = PACKAGE_GROUPS[group_dir].requirements
        if not (root / req_rel).is_file():
            missing_reqs.append(f"{group_dir} -> {req_rel}")
        by_req[req_rel].append(group_dir)

    if missing_reqs:
        print("ERROR: Mapped requirements file(s) missing:", file=sys.stderr)
        for item in missing_reqs:
            print(f"  - {item}", file=sys.stderr)
        return 1

    for group_dir, files in grouped.items():
        group = PACKAGE_GROUPS[group_dir]
        extra = " [needs PostgreSQL for durable tests]" if group.needs_postgres else ""
        print(f"group {group_dir}: {len(files)} file(s), requirements={group.requirements}{extra}")

    if args.dry_run:
        return 0

    venv_root = (args.venv_dir or (root / ".cache" / "ml-test-venvs")).resolve()
    use_venv = args.install and (len(by_req) > 1 or args.venv_dir is not None)

    for req_rel, group_dirs in sorted(by_req.items()):
        python_bin = sys.executable
        if args.install:
            print(f"== installing {req_rel}")
            python_bin = ensure_env_for_requirements(root, req_rel, use_venv, venv_root)

        for group_dir in group_dirs:
            print(f"== unittest {group_dir}")
            env = os.environ.copy()
            prev_pythonpath = env.get("PYTHONPATH", "")
            env["PYTHONPATH"] = f"{root}{os.pathsep}{prev_pythonpath}" if prev_pythonpath else str(root)
            proc = subprocess.run(
                [
                    python_bin,
                    "-m",
                    "unittest",
                    "discover",
                    "-s",
                    group_dir,
                    "-p",
                    "test_*.py",
                    "-v",
                ],
                cwd=str(root),
                env=env,
                check=False,
            )
            if proc.returncode != 0:
                return proc.returncode

    return 0


if __name__ == "__main__":
    raise SystemExit(main())
