"""Run the calibration PoC: python -m ml.experiments.calibration_poc.run --sim-binary PATH."""
from __future__ import annotations

import argparse
import json
import subprocess
import sys
import tempfile
import time
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
from typing import Any

import numpy as np

from ml.anomaly.features import build_features, read_attempts
from ml.anomaly.split import split_groups
from ml.experiments.calibration_poc.calibration import Rules, fit_demo, fit_quiz
from ml.experiments.calibration_poc.fixture import scenario

REPO = Path(__file__).resolve().parents[3]
SEEDS = range(3001, 3021)
PREVALENCES = {"12%": 0.12, "1.67%": 0.0167}
REFERENCE_COHORTS, SENSITIVITY = 6, (2, 4, 6)
# Added after the first run (see "Changes" in PROTOCOL.md): how large must the reference be?
EXPLORE = {"seeds": range(3101, 3111), "students": 1200, "reserved": 48, "sizes": (6, 12, 24, 48)}
CANDIDATES = {"C0": ("demo", False), "C1": ("demo", True), "C2": ("quiz", False), "C3": ("quiz", True)}
FIXTURE_RUNS = 200


def demo_models(work: Path) -> dict[str, tuple[Rules, dict[str, Any]]]:
    csv = work / "demo.csv"
    subprocess.run([sys.executable, str(REPO / "ml/datasets/generate_quiz_behavior.py"), "--students", "2000",
                    "--seed", "42", "--output", str(csv)], check=True, stdout=subprocess.DEVNULL)
    attempts = read_attempts(csv)
    groups = split_groups([a["group_id"] for a in attempts], 42)
    return {name: fit_demo(attempts, groups, one_sided)
            for name, (source, one_sided) in CANDIDATES.items() if source == "demo"}


def simulate(sim: Path, work: Path, seed: int, rate: float, students: int = 300) -> list[dict[str, Any]]:
    out = work / f"{seed}-{rate}"
    subprocess.run([str(sim), "generate", "--students", str(students), "--attempts", "3", "--questions", "20",
                    "--anomaly-rate", str(rate), "--seed", str(seed), "--item-sampling", "fixed",
                    "--params", str(REPO / "ml/ednet/calibration.json"),
                    "--mechanisms", str(REPO / "sim/params/mechanisms.json"),
                    "--worlds", "bl", "--out-dir", str(out)], check=True, stdout=subprocess.DEVNULL)
    return read_attempts(out / "bl.csv")


def one_quiz(task: tuple[Path, Path, int, str, dict[str, Any]]) -> list[dict[str, Any]]:
    sim, work, seed, prevalence, demo = task
    attempts = simulate(sim, work, seed, PREVALENCES[prevalence])
    cohorts = np.random.default_rng(seed).permutation(sorted({a["group_id"] for a in attempts})).tolist()
    test = [a for a in attempts if a["group_id"] in cohorts[REFERENCE_COHORTS:]]
    rows = []
    for name, (source, one_sided) in CANDIDATES.items():
        for size in SENSITIVITY if source == "quiz" else (REFERENCE_COHORTS,):
            rules, reference = demo[name] if source == "demo" else fit_quiz(attempts, cohorts[:size], one_sided)
            frame = build_features(test, reference)
            flagged, cheating = rules.flag(frame), frame.is_anomaly.to_numpy(dtype=bool)
            fired = [names for names, f, c in zip(rules.fired(frame), flagged, cheating, strict=True) if f and not c]
            precision = flagged[cheating].sum() / flagged.sum() if flagged.any() else 0.0
            rows.append({
                "seed": seed, "prevalence": prevalence, "candidate": name, "reference_cohorts": size,
                "cutoff": rules.cutoff, "ordinary": int((~cheating).sum()), "cheating": int(cheating.sum()),
                "fpr": float(flagged[~cheating].mean()), "recall": float(flagged[cheating].mean()),
                "lift": float(precision / cheating.mean()),
                "by_type": {t: float(flagged[(frame.anomaly_type == t).to_numpy()].mean())
                            for t in sorted(set(frame.anomaly_type) - {"none"})},
                "false_alarm_features": {f: sum(f in names for names in fired) for f in {f for n in fired for f in n}},
            })
    return rows


def one_large_quiz(task: tuple[Path, Path, int, str]) -> list[dict[str, Any]]:
    sim, work, seed, prevalence = task
    attempts = simulate(sim, work, seed, PREVALENCES[prevalence], EXPLORE["students"])
    cohorts = np.random.default_rng(seed).permutation(sorted({a["group_id"] for a in attempts})).tolist()
    test = [a for a in attempts if a["group_id"] in cohorts[EXPLORE["reserved"]:]]
    rows = []
    for size in EXPLORE["sizes"]:
        rules, reference = fit_quiz(attempts, cohorts[:size], one_sided=True)
        frame = build_features(test, reference)
        flagged, cheating = rules.flag(frame), frame.is_anomaly.to_numpy(dtype=bool)
        rows.append({"seed": seed, "prevalence": prevalence, "reference_students": size * 20, "cutoff": rules.cutoff,
                     "fpr": float(flagged[~cheating].mean()), "recall": float(flagged[cheating].mean())})
    return rows


def mean_ci(values: list[float]) -> list[float]:
    data = np.asarray(values)
    resamples = data[np.random.default_rng(0).integers(0, len(data), (10_000, len(data)))].mean(axis=1)
    return [float(data.mean()), *np.quantile(resamples, [.025, .975]).tolist()]


def summarize(rows: list[dict[str, Any]]) -> dict[str, Any]:
    summary: dict[str, Any] = {}
    for key in sorted({(r["prevalence"], r["candidate"], r["reference_cohorts"]) for r in rows}):
        group = [r for r in rows if (r["prevalence"], r["candidate"], r["reference_cohorts"]) == key]
        types = sorted({t for r in group for t in r["by_type"]})
        summary["|".join(map(str, key))] = {
            **{m: mean_ci([r[m] for r in group]) for m in ("fpr", "recall", "lift")},
            # A cutoff above the highest possible score: the detector cannot flag anybody.
            "silent_quizzes": sum(r["cutoff"] > 1 for r in group),
            "fpr_worst_quiz": max(r["fpr"] for r in group),
            "by_type": {t: mean_ci([r["by_type"][t] for r in group if t in r["by_type"]]) for t in types},
            "quizzes": len(group),
        }
    return summary


def summarize_reference_size(rows: list[dict[str, Any]]) -> dict[str, Any]:
    result = {}
    for prevalence, size in sorted({(r["prevalence"], r["reference_students"]) for r in rows}):
        group = [r for r in rows if (r["prevalence"], r["reference_students"]) == (prevalence, size)]
        result[f"{prevalence}|{size}"] = {"fpr": mean_ci([r["fpr"] for r in group]),
                                          "recall": mean_ci([r["recall"] for r in group]),
                                          "silent_quizzes": sum(r["cutoff"] > 1 for r in group), "quizzes": len(group)}
    return result


def decide(summary: dict[str, Any]) -> dict[str, Any]:
    """The decision rule of PROTOCOL.md."""
    accepted = [c for c in CANDIDATES if all(
        s["fpr"][0] <= .05 and s["fpr"][2] <= .07 and s["lift"][1] > 1
        for s in (summary[f"{p}|{c}|{REFERENCE_COHORTS}"] for p in PREVALENCES))]
    if not accepted:
        return {"accepted": [], "adopted": None}
    recall = {c: summary[f"12%|{c}|{REFERENCE_COHORTS}"]["recall"][0] for c in accepted}
    best = max(recall.values())
    return {"accepted": accepted, "adopted": next(c for c in accepted if recall[c] >= best - .02)}


def fixture_check(demo: dict[str, Any]) -> dict[str, Any]:
    result = {}
    for name, (rules, reference) in demo.items():
        ordinary, crafted, features = [], [], {}
        for run in range(FIXTURE_RUNS):
            frame = build_features(scenario(run), reference)
            flags = rules.flag(frame)
            ordinary.append(int(flags[:8].sum()))
            crafted.append(int(flags[8:].sum()))
            for names, flagged in zip(rules.fired(frame)[:8], flags[:8], strict=True):
                for feature in names if flagged else []:
                    features[feature] = features.get(feature, 0) + 1
        result[name] = {"runs": FIXTURE_RUNS, "ordinary_flagged_mean": float(np.mean(ordinary)),
                        "ordinary_flagged_histogram": np.bincount(ordinary, minlength=9).tolist(),
                        "runs_with_both_crafted_flagged": int(np.sum(np.array(crafted) == 2)),
                        "features_named_for_ordinary": features}
    return result


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--sim-binary", type=Path, required=True)
    parser.add_argument("--output", type=Path, default=Path(__file__).with_name("results.json"))
    parser.add_argument("--workers", type=int, default=6)
    args = parser.parse_args()
    started = time.time()
    with tempfile.TemporaryDirectory() as folder:
        work = Path(folder)
        demo = demo_models(work)
        tasks = [(args.sim_binary.resolve(), work, seed, p, demo) for p in PREVALENCES for seed in SEEDS]
        with ProcessPoolExecutor(args.workers) as pool:
            rows = [row for quiz in pool.map(one_quiz, tasks) for row in quiz]
            large = [(args.sim_binary.resolve(), work, seed, p) for p in PREVALENCES for seed in EXPLORE["seeds"]]
            explored = [row for quiz in pool.map(one_large_quiz, large) for row in quiz]
    summary = summarize(rows)
    result = {"decision": decide(summary), "fixture": fixture_check(demo), "summary": summary,
              "exploratory_reference_size": summarize_reference_size(explored), "per_quiz": rows}
    args.output.write_text(json.dumps(result, indent=1, sort_keys=True) + "\n", encoding="utf-8")
    print(f"{len(tasks)} quizzes in {time.time() - started:.0f} s, decision: {result['decision']}")


if __name__ == "__main__":
    main()
