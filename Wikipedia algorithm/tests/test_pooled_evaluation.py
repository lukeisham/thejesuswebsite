#!/usr/bin/env python3
"""Smoke tests for pooled_evaluation: no head scores an article it trained on."""
import sys
import unittest
from pathlib import Path
from unittest import mock

import numpy as np

_ALGO_DIR = Path(__file__).resolve().parent.parent
if str(_ALGO_DIR) not in sys.path:
    sys.path.insert(0, str(_ALGO_DIR))

from scripts import pooled_evaluation, train_paragraph_head
from scripts.train_paragraph_head import Article


class SpyHead:
    """A head that records each article it scores after training on it.

    An article's number is the value of its embeddings.
    """

    def __init__(self, trained_on: set[int], leaks: set[int], scored: set[int]) -> None:
        self.trained_on, self.leaks, self.scored = trained_on, leaks, scored

    def with_intercept_shift(self, label: str, offset: float) -> "SpyHead":
        return self

    def predict_labels(self, embeddings: np.ndarray) -> list[str]:
        numbers = {int(row[0]) for row in embeddings}
        self.scored |= numbers
        self.leaks |= numbers & self.trained_on
        return ["data"] * len(embeddings)


def make_article(number: int) -> Article:
    return Article(
        title=f"Article {number}", embeddings=np.full((2, 1), number), llm_labels=["data"] * 2,
        positional=[False] * 2, gold_state="clear_split", aligned=True,
    )


class TestNoHeadScoresItsOwnArticle(unittest.TestCase):
    def setUp(self):
        self.articles = [make_article(i) for i in range(40)]
        self.leaks: set[int] = set()
        self.scored: set[int] = set()

        def fit_spy(articles: list[Article], c_value: float, class_weight: str) -> SpyHead:
            trained_on = {int(a.embeddings[0, 0]) for a in articles}
            return SpyHead(trained_on, self.leaks, self.scored)

        patcher = mock.patch.object(train_paragraph_head, "fit_head", fit_spy)
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_pooled_articles_and_gold_paragraphs_are_scored_out_of_fold(self):
        old_head = SpyHead(set(), self.leaks, set())
        pooled = pooled_evaluation.evaluate_pooled(self.articles, self.articles, old_head, 0.5)
        self.assertEqual(self.scored, set(range(40)))
        self.assertEqual(self.leaks, set())

        self.scored.clear()
        pooled_evaluation.out_of_fold_paragraph_labels(
            [a.title for a in self.articles],
            np.array([a.embeddings[0] for a in self.articles]),
            pooled.fold_heads,
        )
        self.assertEqual(self.scored, set(range(40)))
        self.assertEqual(self.leaks, set())


if __name__ == "__main__":
    unittest.main()
