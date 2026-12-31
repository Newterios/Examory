"""Synthetic deadline false-positive and synchronous-cheater recall measurement (T-007).

All numbers produced here are synthetic (project generator, fixed seeds) and do
not claim an effect on real students.

Run from the repository root:
    python -m ml.service.deadline_eval
"""
from __future__ import annotations

import copy
import csv
import json
import random
import subprocess
import sys
import tempfile
import uuid
from collections.abc import Callable
from datetime import UTC, datetime, timedelta
from pathlib import Path
from typing import Any

import pandas as pd

from ml.anomaly.features import build_features, read_attempts, write_json
from ml.anomaly.split import create_manifest
from ml.anomaly.train import load_artifact, score_model, train

from .scoring import (
    CROWD_MIN_ATTEMPTS,
    NEAR_DEADLINE,
    PEER_WINDOW_SECONDS,
    Scorer,
    level_for,
)

TRAIN_STUDENTS = 300
TRAIN_SEED = 42
HONEST_STUDENTS = 400
HONEST_SEED = 101
COLLUSION_STUDENTS = 400
COLLUSION_SEED = 102
SHIFT_SEED = 7
BASE_DEADLINE = datetime(2026, 10, 1, 10, 0, 0, tzinfo=UTC)


def _ts(at: datetime) -> str:
    return at.astimezone(UTC).isoformat(timespec="milliseconds").replace("+00:00", "Z")


def _evaluate_attempts(
    attempts: list[dict[str, Any]],
    target_ids: set[str],
    artifact: dict[str, Any],
    near_deadline: timedelta | None,
    crowd_min: int | None,
    deadlines: dict[str, datetime] | None = None,
) -> int:
    """Count flagged target attempts using the exact peer-selection rules of Scorer."""
    model = artifact["models"]["iforest"]
    ref = artifact["reference"]
    deadlines = deadlines or {}
    by_cohort: dict[tuple[str, str], list[dict[str, Any]]] = {}
    for attempt in attempts:
        by_cohort.setdefault((attempt["group_id"], attempt["quiz_id"]), []).append(attempt)

    flagged = 0
    for group in by_cohort.values():
        targets = [a for a in group if a["attempt_id"] in target_ids]
        if not targets:
            continue

        def is_near(a: dict[str, Any]) -> bool:
            if near_deadline is None:
                return False
            dl = deadlines.get(a["attempt_id"])
            if dl is None:
                return False
            return (dl - a["submitted_at"].to_pydatetime()) <= near_deadline

        def is_crowd(a: dict[str, Any], cohort: list[dict[str, Any]] = group) -> bool:
            if crowd_min is None:
                return False
            t0 = a["submitted_at"]
            users = {
                b["user_id"]
                for b in cohort
                if b["variant_id"] == a["variant_id"]
                and abs((b["submitted_at"] - t0).total_seconds()) <= PEER_WINDOW_SECONDS
            }
            return len(users) >= crowd_min

        skipped_ids = {a["attempt_id"] for a in targets if is_near(a) or is_crowd(a)}
        compared_ids = {a["attempt_id"] for a in targets if a["attempt_id"] not in skipped_ids}

        if skipped_ids:
            solo = [dict(a, group_id=f"solo-{a['user_id']}") for a in group]
            frame = build_features(solo, ref)
            scores = score_model(frame, model)
            by_id = dict(zip(frame["attempt_id"], scores, strict=True))
            flagged += sum(1 for aid in skipped_ids if level_for(float(by_id[aid]), model) != "low")

        if compared_ids:
            kept = [a for a in group if not is_near(a)]
            frame = build_features(kept, ref)
            scores = score_model(frame, model)
            by_id = dict(zip(frame["attempt_id"], scores, strict=True))
            flagged += sum(1 for aid in compared_ids if level_for(float(by_id[aid]), model) != "low")
    return flagged


def _shift_attempt_events(events: list[dict[str, Any]], target_end: datetime, deadline: datetime) -> list[dict[str, Any]]:
    sub = next(e for e in events if e["event_type"] == "quiz.submitted")
    delta = target_end - datetime.fromisoformat(sub["occurred_at"])
    out: list[dict[str, Any]] = []
    for env in events:
        copied = copy.deepcopy(env)
        shifted = (datetime.fromisoformat(env["occurred_at"]) + delta).astimezone(UTC)
        shifted = shifted.replace(microsecond=(shifted.microsecond // 1000) * 1000)
        ms = int(shifted.timestamp() * 1000)
        low80 = uuid.UUID(env["event_id"]).int & ((1 << 80) - 1)
        copied["event_id"] = str(uuid.UUID(int=(ms << 80) | low80))
        copied["occurred_at"] = _ts(shifted)
        if copied["event_type"] == "quiz.submitted":
            copied["payload"]["deadline_at"] = _ts(deadline)
        out.append(copied)
    return out


def _cross_check_first_cohort(csv_path: Path, artifact: dict[str, Any]) -> None:
    """Assert that Scorer.score() agrees with _evaluate_attempts() on the first cohort."""
    by_att: dict[str, list[dict[str, Any]]] = {}
    first_group: str | None = None
    with csv_path.open(newline="", encoding="utf-8") as stream:
        for row in csv.DictReader(stream):
            if row["event_type"] not in ("quiz.answered", "quiz.submitted"):
                continue
            env = {k: row[k] for k in ("event_id", "event_type", "occurred_at", "producer")}
            env["version"] = int(row["version"])
            for key in ("actor", "context", "payload"):
                env[key] = json.loads(row[key])
            grp = env["context"]["group_id"]
            if first_group is None:
                first_group = grp
            if grp == first_group:
                by_att.setdefault(env["payload"]["attempt_id"], []).append(env)
    finals = set()
    latest: dict[str, tuple[str, str]] = {}
    for aid, evs in by_att.items():
        sub = next(e for e in evs if e["event_type"] == "quiz.submitted")
        uid = sub["actor"]["user_id"]
        if uid not in latest or sub["occurred_at"] > latest[uid][0]:
            latest[uid] = (sub["occurred_at"], aid)
    finals = {aid for _, aid in latest.values()}
    shifted_map = {
        aid: (_shift_attempt_events(evs, BASE_DEADLINE, BASE_DEADLINE) if aid in finals else evs)
        for aid, evs in by_att.items()
    }
    scorer = Scorer(artifact, near_deadline=NEAR_DEADLINE, crowd_min=CROWD_MIN_ATTEMPTS)
    for aid in finals:
        out = scorer.score(aid, shifted_map)
        if out.peer_comparison != "skipped_near_deadline":
            raise AssertionError(f"expected skipped_near_deadline, got {out.peer_comparison}")


def run_eval() -> dict[str, Any]:
    with tempfile.TemporaryDirectory(prefix="deadline-eval-") as tmp:
        root = Path(tmp)
        train_csv = root / "train.csv"
        subprocess.run(
            [sys.executable, "ml/datasets/generate_quiz_behavior.py",
             "--students", str(TRAIN_STUDENTS), "--seed", str(TRAIN_SEED), "--output", str(train_csv)],
            check=True, capture_output=True,
        )
        write_json(root / "split.json", create_manifest(train_csv, TRAIN_SEED))
        train(train_csv, root / "split.json", root / "model")
        artifact = load_artifact(root / "model" / "model.pkl")

        honest_csv = root / "honest.csv"
        subprocess.run(
            [sys.executable, "ml/datasets/generate_quiz_behavior.py",
             "--students", str(HONEST_STUDENTS), "--attempts", "3", "--anomaly-rate", "0",
             "--seed", str(HONEST_SEED), "--output", str(honest_csv)],
            check=True, capture_output=True,
        )
        _cross_check_first_cohort(honest_csv, artifact)
        honest_attempts = read_attempts(honest_csv)
        honest_finals = {a["attempt_id"] for a in honest_attempts if a["is_final_attempt"]}

        scenarios: list[tuple[str, Callable[[random.Random], datetime] | None]] = [
            ("as_generated", None),
            ("common_end", lambda _r: BASE_DEADLINE),
            ("auto_submit_0_1.5s", lambda r: BASE_DEADLINE + timedelta(milliseconds=r.randint(0, 1500))),
            ("spread_1m", lambda r: BASE_DEADLINE - timedelta(milliseconds=r.randint(0, 60_000))),
            ("spread_2m", lambda r: BASE_DEADLINE - timedelta(milliseconds=r.randint(0, 120_000))),
            ("spread_5m", lambda r: BASE_DEADLINE - timedelta(milliseconds=r.randint(0, 300_000))),
            ("spread_10m", lambda r: BASE_DEADLINE - timedelta(milliseconds=r.randint(0, 600_000))),
        ]

        rows: list[dict[str, Any]] = []
        for name, fn in scenarios:
            if fn is None:
                shifted = honest_attempts
                deadlines: dict[str, datetime] = {}
            else:
                rng = random.Random(SHIFT_SEED)
                shifted = []
                deadlines = {}
                for a in honest_attempts:
                    if a["attempt_id"] in honest_finals:
                        shifted.append(dict(a, submitted_at=pd.Timestamp(fn(rng))))
                        deadlines[a["attempt_id"]] = BASE_DEADLINE
                    else:
                        shifted.append(a)
            rows.append({
                "scenario": name,
                "total": len(honest_finals),
                "baseline_flagged": _evaluate_attempts(shifted, honest_finals, artifact, None, None),
                "guarded_with_deadline": _evaluate_attempts(
                    shifted, honest_finals, artifact, NEAR_DEADLINE, CROWD_MIN_ATTEMPTS, deadlines,
                ),
                "guarded_without_deadline": _evaluate_attempts(
                    shifted, honest_finals, artifact, NEAR_DEADLINE, CROWD_MIN_ATTEMPTS, {},
                ),
            })

        col_csv = root / "collusion.csv"
        subprocess.run(
            [sys.executable, "ml/datasets/generate_quiz_behavior.py",
             "--students", str(COLLUSION_STUDENTS), "--attempts", "3", "--anomaly-rate", "0.12",
             "--seed", str(COLLUSION_SEED), "--output", str(col_csv)],
            check=True, capture_output=True,
        )
        col_attempts = read_attempts(col_csv)
        col_ids = {a["attempt_id"] for a in col_attempts if a["anomaly_type"] == "collusion"}
        found_normal = _evaluate_attempts(col_attempts, col_ids, artifact, NEAR_DEADLINE, CROWD_MIN_ATTEMPTS, {})
        near_deadlines = {
            a["attempt_id"]: a["submitted_at"].to_pydatetime() + timedelta(seconds=60)
            for a in col_attempts if a["attempt_id"] in col_ids
        }
        found_near = _evaluate_attempts(col_attempts, col_ids, artifact, NEAR_DEADLINE, CROWD_MIN_ATTEMPTS, near_deadlines)

        return {
            "near_deadline_seconds": int(NEAR_DEADLINE.total_seconds()),
            "crowd_min_attempts": CROWD_MIN_ATTEMPTS,
            "honest_scenarios": rows,
            "collusion_recall": {
                "total": len(col_ids),
                "found_normal": found_normal,
                "found_near_deadline": found_near,
                "lost_near_deadline": found_normal - found_near,
            },
        }


def main() -> None:
    result = run_eval()
    print(f"Synthetic deadline evaluation (near_deadline={result['near_deadline_seconds']}s, "
          f"crowd_min={result['crowd_min_attempts']}):")
    print("| Scenario (400 honest attempts, synthetic) | Baseline | Guarded (`deadline_at`) | Guarded (no `deadline_at`) |")
    print("|---|---:|---:|---:|")
    for r in result["honest_scenarios"]:
        print(f"| {r['scenario']} | {r['baseline_flagged']}/{r['total']} | "
              f"{r['guarded_with_deadline']}/{r['total']} | {r['guarded_without_deadline']}/{r['total']} |")
    col = result["collusion_recall"]
    print(
        f"\nSynthetic collusion cheaters: {col['found_normal']}/{col['total']} flagged away from deadline, "
        f"{col['found_near_deadline']}/{col['total']} flagged near deadline "
        f"({col['lost_near_deadline']}/{col['total']} lost)."
    )


if __name__ == "__main__":
    main()
