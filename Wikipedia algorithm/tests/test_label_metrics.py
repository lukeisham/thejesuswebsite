#!/usr/bin/env python3
"""Smoke tests for label_metrics: the scores shared by the report, the gate and the trainers."""
import sys
import unittest
from pathlib import Path

_ALGO_DIR = Path(__file__).resolve().parent.parent
if str(_ALGO_DIR) not in sys.path:
    sys.path.insert(0, str(_ALGO_DIR))

from scripts import label_metrics


class TestKappa(unittest.TestCase):
    def test_kappa_is_one_for_identical_and_zero_for_chance(self):
        same = ["data", "close", "interpretation", "data"]
        self.assertEqual(label_metrics.cohen_kappa(same, same), 1.0)
        # Always "data" against a mixed list agrees by chance only.
        mixed = ["data", "close", "data", "close"]
        self.assertEqual(label_metrics.cohen_kappa(["data"] * 4, mixed), 0.0)

    def test_kappa_accepts_labels_outside_the_paragraph_set(self):
        states = ["clear_split", "one_sided", "clear_split", "muddled"]
        self.assertEqual(label_metrics.cohen_kappa(states, states), 1.0)


class TestPerLabelScores(unittest.TestCase):
    def test_per_label_recall_counts_each_gold_label(self):
        recall = label_metrics.per_label_recall(["a", "a", "b", "b"], ["a", "b", "b", "b"])
        self.assertEqual(recall, {"a": 0.5, "b": 1.0})

    def test_macro_f1_is_one_when_right_and_scores_an_unpredicted_label_zero(self):
        gold = ["a", "a", "b"]
        self.assertEqual(label_metrics.macro_f1(gold, gold), 1.0)
        self.assertAlmostEqual(label_metrics.macro_f1(gold, ["a", "a", "a"]), (0.8 + 0) / 2)


if __name__ == "__main__":
    unittest.main()
