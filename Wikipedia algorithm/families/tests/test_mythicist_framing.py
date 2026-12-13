"""Unit tests for the mythicist-framing family."""

import unittest

from families.mythicist_framing import score


class TestMythicistFraming(unittest.TestCase):
    """Tests for mythicist-framing scoring logic."""

    def test_no_names_found(self) -> None:
        """No mythicist names in text → zero contribution."""
        result = score(
            "Jesus was a historical figure.", [],
            {}, 0, embedder=None,
        )
        self.assertEqual(result["contribution"], 0)
        self.assertEqual(result["name_count"], 0)

    def test_carrier_detected(self) -> None:
        """Carrier name in text → fires."""
        result = score(
            "According to Richard Carrier, Jesus may never have existed.", [],
            {}, 3, embedder=None,
        )
        self.assertGreaterEqual(result["name_count"], 1)
        self.assertIn("carrier", result["names_found"])

    def test_imbalance_surcharge_when_no_debate(self) -> None:
        """Imbalance surcharge applied when balanced-debate = 0."""
        result = score(
            "Richard Carrier argues that Jesus was a mythical figure.", [],
            {}, 0, embedder=None,
        )
        self.assertTrue(result.get("imbalance_applied", False))

    def test_one_name_doubled_debate_nonzero_is_minus_six(self) -> None:
        """One name: -3, ×2 (data label) = -6, no surcharge."""
        result = score(
            "Richard Carrier argues that Jesus was a mythical figure.", ["data"],
            {}, 3, embedder=None,
        )
        self.assertEqual(result["placement_multiplier"], 2.0)
        self.assertEqual(result["contribution"], -6)

    def test_three_names_doubled_no_debate_is_minus_sixteen(self) -> None:
        """Three names: -9 clamps at -7, ×2 = -14, surcharge -2 = -16 (MYTHICIST_MAX)."""
        result = score(
            "Richard Carrier, Robert M. Price and Earl Doherty all argue the point.",
            ["data"], {}, 0, embedder=None,
        )
        self.assertEqual(result["name_count"], 3)
        self.assertEqual(result["contribution"], -16)

    def test_one_name_halved_debate_nonzero_is_minus_one(self) -> None:
        """One name in interpretation only: -3 × 0.5 = -1.5, truncated toward zero to -1."""
        result = score(
            "Richard Carrier argues that Jesus was a mythical figure.",
            ["interpretation"], {}, 3, embedder=None,
        )
        self.assertEqual(result["placement_multiplier"], 0.5)
        self.assertEqual(result["contribution"], -1)


if __name__ == "__main__":
    unittest.main()
