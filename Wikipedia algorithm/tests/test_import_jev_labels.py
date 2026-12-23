"""Smoke tests for scripts/import_jev_labels.py."""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts import import_jev_labels  # noqa: E402

CACHE = {"Article A": ["P1", "P2", "P3", "P4"], "Empty": []}


def raw(indexes: list[int]) -> dict:
    labels = ["data", "data", "interpretation", "interpretation"]
    return {"model": "jev-test", "records": [
        {"article_title": "Article A", "paragraph_index": i, "label": labels[i]}
        for i in indexes]}


class TestImportJevLabels(unittest.TestCase):

    def test_builds_corpus_and_replaces_bucket_entry(self) -> None:
        corpus = import_jev_labels.build_corpus(raw([3, 0, 1, 2]), CACHE)
        self.assertEqual(corpus["prompt_version"], "jev-ad451")
        self.assertEqual(corpus["articles"]["Article A"]["labels"],
                         ["data", "data", "interpretation", "interpretation"])
        old = {"label_source": "embedding_fallback", "tier_state": "muddled",
               "paragraphs": [], "separation": 0.0, "tier": 0}
        empty = dict(old, tier_state="unclassifiable")
        rebuilt = import_jev_labels.rebuild_bucket_labels(
            corpus, {"Article A": old, "Empty": empty}, CACHE)
        self.assertEqual(rebuilt["Article A"]["tier_state"], "clear_split")
        self.assertEqual(rebuilt["Article A"]["embedding_tier_state"], "muddled")
        self.assertEqual(rebuilt["Empty"], empty)

    def test_index_gap_fails(self) -> None:
        with self.assertRaisesRegex(ValueError, "skip a paragraph index"):
            import_jev_labels.build_corpus(raw([0, 1, 3]), CACHE)

    def test_count_mismatch_fails(self) -> None:
        with self.assertRaisesRegex(ValueError, "3 Jev labels, 4 fetched"):
            import_jev_labels.build_corpus(raw([0, 1, 2]), CACHE)


if __name__ == "__main__":
    unittest.main()
