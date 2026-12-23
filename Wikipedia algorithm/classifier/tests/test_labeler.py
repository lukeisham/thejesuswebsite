"""Smoke tests for classifier/labeler.py's scoring rules."""

import unittest

from classifier.labeler import classify_paragraphs
from classifier.tests.fakes import CentroidOnlyStores

ARTICLE = "Lede paragraph.\n\nBody paragraph."


class TestScoringRule(unittest.TestCase):
    def test_centroid_scores_the_positive_embeddings(self) -> None:
        labelled = classify_paragraphs(
            ARTICLE, CentroidOnlyStores(), scoring_rule="centroid")
        self.assertEqual([p["label"] for p in labelled], ["other", "data"])

    def test_mean_cosine_scores_the_similarities(self) -> None:
        labelled = classify_paragraphs(
            ARTICLE, CentroidOnlyStores(), scoring_rule="mean-cosine")
        self.assertEqual(labelled[1]["label"], "neither")

    def test_empty_article_has_no_paragraphs(self) -> None:
        self.assertEqual(classify_paragraphs("", CentroidOnlyStores()), [])


if __name__ == "__main__":
    unittest.main()
