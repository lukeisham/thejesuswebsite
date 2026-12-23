"""Smoke tests for families/registry.py."""

import unittest

from families import registry


class TestRegistry(unittest.TestCase):
    def test_balanced_debate_is_scored_first(self) -> None:
        self.assertEqual(next(iter(registry.FAMILIES)), "balanced-debate")
        self.assertEqual(set(registry.FAMILIES), set(registry.FALLBACK_SIGNAL_KEYS))

    def test_family_below_the_precision_floor_is_inactive(self) -> None:
        thresholds = {"jesus-seminar": {"precision": 0.5}}
        self.assertFalse(registry.is_family_active("jesus-seminar", thresholds))

    def test_unknown_family_raises(self) -> None:
        with self.assertRaises(KeyError):
            registry.get_family_module("invented")


if __name__ == "__main__":
    unittest.main()
