"""Unit tests for the jesus-seminar family."""

import unittest

from families.jesus_seminar import score


class TestJesusSeminar(unittest.TestCase):
    """Tests for jesus-seminar scoring logic."""

    def test_no_names_found(self) -> None:
        result = score("Jesus was a teacher.", [], 3, embedder=None)
        self.assertEqual(result["contribution"], 0)

    def test_funk_detected(self) -> None:
        result = score(
            "Robert Funk of the Jesus Seminar argued...", [],
            3, embedder=None,
        )
        self.assertIn("funk", result["names_found"])

    def test_crossan_detected(self) -> None:
        result = score(
            "John Dominic Crossan's analysis of the parables...", [],
            3, embedder=None,
        )
        self.assertIn("crossan", result["names_found"])

    def test_one_name_doubled_debate_nonzero_is_minus_six(self) -> None:
        """One name: -3, ×2 (data label) = -6, no surcharge."""
        result = score(
            "Robert Funk of the Jesus Seminar argued...", ["data"],
            3, embedder=None,
        )
        self.assertEqual(result["placement_multiplier"], 2.0)
        self.assertEqual(result["contribution"], -6)

    def test_three_names_doubled_no_debate_is_minus_fourteen(self) -> None:
        """Three names: -9 clamps at -6, ×2 = -12, surcharge -2 = -14 (JESUS_SEMINAR_MAX)."""
        result = score(
            "Robert Funk, John Dominic Crossan and Marcus Borg argue the point.",
            ["data"], 0, embedder=None,
        )
        self.assertEqual(result["name_count"], 3)
        self.assertEqual(result["contribution"], -14)

    def test_one_name_halved_debate_nonzero_is_minus_one(self) -> None:
        """One name in interpretation only: -3 × 0.5 = -1.5, truncated toward zero to -1."""
        result = score(
            "Robert Funk of the Jesus Seminar argued...", ["interpretation"],
            3, embedder=None,
        )
        self.assertEqual(result["placement_multiplier"], 0.5)
        self.assertEqual(result["contribution"], -1)


if __name__ == "__main__":
    unittest.main()
