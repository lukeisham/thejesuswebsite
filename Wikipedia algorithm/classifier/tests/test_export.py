"""Smoke tests for classifier/export.py."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from classifier import export
from classifier.tests.fakes import CentroidOnlyStores

ARTICLE = "Lede paragraph.\n\nBody paragraph."


class FailingStores:
    def query_all_batch(self, *args, **kwargs):
        raise RuntimeError("inference failed")


class TestExport(unittest.TestCase):
    def export_one(self, stores) -> dict:
        with tempfile.TemporaryDirectory() as tmp, \
             patch.object(export, "load_llm_corpus", return_value={}):
            path = export.export_batch(
                {"Invented": ARTICLE}, stores, Path(tmp) / "labels.json")
            return json.loads(path.read_text(encoding="utf-8"))["Invented"]

    def test_export_article_uses_the_configured_rule(self) -> None:
        with patch.object(export, "SCORING_RULE", "centroid"):
            record = export.export_article("Invented", ARTICLE, CentroidOnlyStores())
        self.assertEqual(record["paragraphs"], ["other", "data"])

    def test_export_batch_writes_the_record(self) -> None:
        record = self.export_one(CentroidOnlyStores())
        self.assertEqual(record["label_source"], "embedding_fallback")
        self.assertEqual(record["paragraph_texts"], ARTICLE.split("\n\n"))

    def test_export_batch_marks_a_failed_article(self) -> None:
        with self.assertLogs(export.logger, "ERROR"):
            record = self.export_one(FailingStores())
        self.assertTrue(record["error"])


if __name__ == "__main__":
    unittest.main()
