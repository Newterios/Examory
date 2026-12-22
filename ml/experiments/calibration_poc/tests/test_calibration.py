import copy
import unittest

import numpy as np

from ml.anomaly.features import FEATURE_COLUMNS, build_features
from ml.experiments.calibration_poc.calibration import (
    SUSPICIOUS_TAIL,
    fit_quiz,
    label_free_cutoff,
)
from ml.experiments.calibration_poc.fixture import scenario
from ml.experiments.calibration_poc.run import decide


def ordinary_quiz(runs: int) -> list[dict]:
    """Ordinary fixture attempts, eight per cohort."""
    attempts = []
    for run in range(runs):
        for attempt in scenario(run)[:8]:
            attempts.append(attempt | {"attempt_id": f"{run}-{attempt['attempt_id']}", "user_id": f"{run}-{attempt['user_id']}",
                                       "group_id": f"g{run:02d}"})
    return attempts


class CutoffTest(unittest.TestCase):
    def test_at_most_five_percent_reach_the_cutoff(self):
        scores = np.random.default_rng(1).random(200)
        self.assertLessEqual((scores >= label_free_cutoff(scores)).mean(), .05)

    def test_ties_are_never_split(self):
        # 30 of 100 attempts share the top score. Flagging them breaks the limit, so nobody is flagged.
        scores = np.concatenate([np.linspace(0, .9, 70), np.ones(30)])
        self.assertGreater(label_free_cutoff(scores), 1)

    def test_too_few_attempts_are_refused(self):
        with self.assertRaises(ValueError):
            label_free_cutoff(np.zeros(19))


class QuizCalibrationTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.attempts = ordinary_quiz(20)
        cls.cohorts = sorted({a["group_id"] for a in cls.attempts})

    def test_labels_are_not_read(self):
        relabelled = copy.deepcopy(self.attempts)
        for attempt in relabelled[::3]:
            attempt["is_anomaly"] = 1
        self.assertEqual(fit_quiz(self.attempts, self.cohorts, True)[0].cutoff,
                         fit_quiz(relabelled, self.cohorts, True)[0].cutoff)

    def test_test_cohorts_do_not_influence_the_fit(self):
        changed = copy.deepcopy(self.attempts)
        for attempt in changed:
            if attempt["group_id"] == self.cohorts[-1]:
                attempt["duration_ms"] = 1
        first, _ = fit_quiz(self.attempts, self.cohorts[:-1], True)
        second, _ = fit_quiz(changed, self.cohorts[:-1], True)
        self.assertEqual(first.cutoff, second.cutoff)
        np.testing.assert_array_equal(first.sorted_reference, second.sorted_reference)

    def test_slow_attempt_raises_only_the_two_sided_score(self):
        slow = copy.deepcopy(self.attempts[0])
        slow["first_times"] = {q: 10 * t for q, t in slow["first_times"].items()}
        slow["duration_ms"] *= 10
        slow["changes_count"], slow["changes_fraction"] = 0, 0.0
        two_sided, reference = fit_quiz(self.attempts, self.cohorts, False)
        one_sided, _ = fit_quiz(self.attempts, self.cohorts, True)
        frame = build_features([slow], reference)
        self.assertEqual(two_sided.score(frame)[0], 1)
        self.assertLess(one_sided.score(frame)[0], 1)

    def test_variance_alone_never_fires_one_sided(self):
        rules, reference = fit_quiz(self.attempts, self.cohorts, True)
        columns = rules.column_scores(build_features(self.attempts, reference))
        silent = [i for i, c in enumerate(FEATURE_COLUMNS) if c not in SUSPICIOUS_TAIL]
        self.assertIn("answer_time_variance_ms2", [FEATURE_COLUMNS[i] for i in silent])
        self.assertEqual(columns[:, silent].max(), 0)

    def test_crafted_attempts_get_the_top_score(self):
        rules, reference = fit_quiz(self.attempts, self.cohorts, True)
        self.assertEqual(rules.score(build_features(scenario(99), reference))[8:].tolist(), [1, 1])


class DecisionTest(unittest.TestCase):
    @staticmethod
    def summary(**fpr):
        return {f"{p}|{c}|6": {"fpr": [fpr[c], fpr[c], fpr[c] + .01], "recall": [r, r, r], "lift": [2, 1.5, 3]}
                for p in ("12%", "1.67%") for c, r in zip(("C0", "C1", "C2", "C3"), (.5, .5, .20, .21), strict=True)}

    def test_accurate_but_noisy_candidate_is_rejected_and_simpler_one_wins(self):
        self.assertEqual(decide(self.summary(C0=.2, C1=.2, C2=.03, C3=.03)), {"accepted": ["C2", "C3"], "adopted": "C2"})

    def test_nothing_accepted(self):
        self.assertIsNone(decide(self.summary(C0=.2, C1=.2, C2=.2, C3=.2))["adopted"])


if __name__ == "__main__":
    unittest.main()
