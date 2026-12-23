"""Smoke tests for scripts/rank_diff.py with invented rows."""

import unittest

from scripts import rank_diff

ROWS = [
    {"title": "Alpha", "net_score": "5", "data_interp_tier": "muddled",
     "data_interp_split_contribution": "0"},
    {"title": "Beta", "net_score": "1", "data_interp_tier": "clear_split",
     "data_interp_split_contribution": "0"},
]


class TestRankDiff(unittest.TestCase):
    def test_new_weight_moves_the_clear_split_article_up(self) -> None:
        before = rank_diff.compute_rankings(ROWS, {"clear_split": 0})
        after = rank_diff.compute_rankings(ROWS, {"clear_split": 10})
        diff = rank_diff.diff_rankings(before, after, 10)
        self.assertEqual([a["title"] for a in after], ["Beta", "Alpha"])
        self.assertEqual(diff["articles_with_rank_change"], 2)

    def test_unreadable_score_counts_as_zero(self) -> None:
        ranked = rank_diff.compute_rankings(
            [{"title": "Gamma", "net_score": "n/a"}], {})
        self.assertEqual(ranked[0]["net_score"], 0.0)


if __name__ == "__main__":
    unittest.main()
