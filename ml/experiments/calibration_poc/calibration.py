"""Four calibrations of the quantile rules, see PROTOCOL.md.

The frozen pipeline in ml/anomaly is imported and not modified. The one thing
added to it here is the choice of tails and a cutoff that needs no labels.
"""
from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np
import pandas as pd

from ml.anomaly.features import FEATURE_COLUMNS, build_features, fit_reference
from ml.anomaly.train import choose_threshold, matrix

# -1: a low value is suspicious, +1: a high value is. A feature that is missing
# here has no suspicious tail and never raises a signal under "one-sided".
SUSPICIOUS_TAIL = {
    "mean_answer_time_ms": -1, "median_answer_time_ms": -1, "p10_answer_time_ms": -1,
    "final_answer_time_ms": -1, "duration_ms": -1,
    "fast_answer_fraction": 1, "changes_count": 1, "changes_fraction": 1, "z_score": 1,
    "synchronous_count": 1, "max_answer_agreement": 1, "rarity_agreement": 1,
}
MAX_FPR = 0.05


@dataclass(frozen=True)
class Rules:
    """Sorted reference values per column, the medians used for gaps, the tails and the cutoff."""

    sorted_reference: np.ndarray
    medians: np.ndarray
    one_sided: bool
    cutoff: float = float("nan")

    def column_scores(self, frame: pd.DataFrame) -> np.ndarray:
        values, _ = matrix(frame, FEATURE_COLUMNS, self.medians)
        signed = np.empty_like(values)
        for i in range(values.shape[1]):
            reference = self.sorted_reference[:, i]
            left = np.searchsorted(reference, values[:, i], side="left")
            right = np.searchsorted(reference, values[:, i], side="right")
            signed[:, i] = (left + right) / len(reference) - 1  # -1 lowest, 0 median, +1 highest
        if not self.one_sided:
            return np.abs(signed)
        tails = np.array([SUSPICIOUS_TAIL.get(c, 0) for c in FEATURE_COLUMNS] + [0] * len(FEATURE_COLUMNS))
        return np.maximum(signed * tails, 0)

    def score(self, frame: pd.DataFrame) -> np.ndarray:
        return self.column_scores(frame).max(axis=1)

    def flag(self, frame: pd.DataFrame) -> np.ndarray:
        return self.score(frame) >= self.cutoff

    def fired(self, frame: pd.DataFrame) -> list[list[str]]:
        """Names of the features at or beyond the cutoff, per attempt."""
        names = FEATURE_COLUMNS + [f"{c}.missing" for c in FEATURE_COLUMNS]
        return [[names[i] for i in np.flatnonzero(row >= self.cutoff)] for row in self.column_scores(frame)]


def label_free_cutoff(scores: np.ndarray, max_rate: float = MAX_FPR) -> float:
    """Smallest cutoff that at most `max_rate` of the calibration attempts reach (ties count as reached)."""
    if len(scores) < round(1 / max_rate):
        raise ValueError(f"{len(scores)} calibration attempts cannot support a rate of {max_rate}")
    candidates = np.append(np.unique(scores), np.nextafter(scores.max(), np.inf))
    reached = np.array([(scores >= c).mean() for c in candidates])
    return float(candidates[np.argmax(reached <= max_rate + 1e-12)])


def fit_ranks(frame: pd.DataFrame, one_sided: bool) -> Rules:
    values, medians = matrix(frame, FEATURE_COLUMNS)
    return Rules(np.sort(values, axis=0), medians, one_sided)


def fit_demo(attempts: list[dict[str, Any]], groups: dict[str, list[str]], one_sided: bool
             ) -> tuple[Rules, dict[str, Any]]:
    """C0 and C1: ranks from normal training cohorts, cutoff from labelled validation cohorts."""
    reference = fit_reference([a for a in attempts if a["group_id"] in groups["train"] and a["is_anomaly"] == 0])
    frame = build_features(attempts, reference)
    rules = fit_ranks(frame[frame.group_id.isin(groups["train"]) & (frame.is_anomaly == 0)], one_sided)
    validation = frame[frame.group_id.isin(groups["validation"])]
    chosen = choose_threshold(validation.is_anomaly.to_numpy(dtype=int), rules.score(validation), MAX_FPR)
    return Rules(rules.sorted_reference, rules.medians, one_sided, chosen["threshold"]), reference


def fit_quiz(attempts: list[dict[str, Any]], cohorts: list[str], one_sided: bool) -> tuple[Rules, dict[str, Any]]:
    """C2 and C3: the quiz's own attempts, labels never read. First half ranks, second half cutoff."""
    if len(cohorts) < 2:
        raise ValueError("Need at least two reference cohorts")
    half = len(cohorts) // 2
    reference = fit_reference([a for a in attempts if a["group_id"] in cohorts[:half]])
    frame = build_features([a for a in attempts if a["group_id"] in cohorts], reference)
    rules = fit_ranks(frame[frame.group_id.isin(cohorts[:half])], one_sided)
    cutoff = label_free_cutoff(rules.score(frame[frame.group_id.isin(cohorts[half:])]))
    return Rules(rules.sorted_reference, rules.medians, one_sided, cutoff), reference
