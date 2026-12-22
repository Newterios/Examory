"""The ten attempts of the M4 scenario, rebuilt from the draws of services/grading/integration/m4_e2e_test.go."""
from __future__ import annotations

import hashlib
from typing import Any

import pandas as pd

QUESTIONS = 20
START = pd.Timestamp("2026-12-22T09:00:00Z")


def rnd(label: str, n: int) -> int:
    """Same deterministic draw as rnd() of the Go test."""
    return int.from_bytes(hashlib.sha256(label.encode()).digest()[:4], "big") % n


def scenario(run: int) -> list[dict[str, Any]]:
    """One run in the shape of features.read_attempts: eight ordinary attempts, then fastA and fastB.

    The Go test labels its draws with question ids that the server creates, so
    the individual times differ from run to run. `run` stands for those ids.
    """
    return [_attempt(f"normal{i}", run, START + pd.Timedelta(seconds=90 * i), fast=False) for i in range(8)] + [
        _attempt(name, run, START + pd.Timedelta(minutes=30), fast=True) for name in ("fastA", "fastB")]


def _attempt(name: str, run: int, start: pd.Timestamp, fast: bool) -> dict[str, Any]:
    t, first, final, changes, correct = 0, {}, {}, 0, 0
    last = 0
    for i in range(QUESTIONS):
        question, key = f"r{run}q{i:02d}", i % 4
        t += 300
        shown, choice = t, key
        if fast:
            t += 600 + rnd(name + question, 300)
        else:
            t += 14000 + rnd(name + question, 22000)
            if rnd("wrong" + name + question, 100) < 25:
                choice = rnd("opt" + name + question, 4)
            if rnd("change" + name + question, 100) < 12:
                first[question] = t - shown
                changes += 1
                t += 3000 + rnd("c2" + name + question, 6000)
        first.setdefault(question, t - shown)
        last = t - shown
        final[question] = hashlib.sha256(f"{question}:{choice}".encode()).hexdigest()
        correct += choice == key
    duration = t + 1000 + (400 if name == "fastB" else 0)
    return {
        "attempt_id": name, "user_id": name, "group_id": "m4", "context": {}, "quiz_id": "m4", "variant_id": "v1",
        "submitted_at": start + pd.Timedelta(milliseconds=duration), "duration_ms": duration,
        "changes_count": changes, "changes_fraction": changes / (QUESTIONS + changes),
        "score_percent": 100 * correct / QUESTIONS, "first_times": first, "final_hashes": final,
        "final_answer_time_ms": last, "is_anomaly": int(fast), "anomaly_type": "fast" if fast else "none",
        "history_missing": 1, "score_delta": None, "history_sd": None, "is_final_attempt": True,
    }
