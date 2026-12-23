"""Smoke tests for scripts/llm_label_validate.py with invented paragraphs."""

import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from scripts import llm_label_validate as validate


def row(gold: str, pred: str) -> dict:
    return {"article_title": "Invented", "text": "t",
            "gold_label": gold, "pred_label": pred}


class TestValidate(unittest.TestCase):
    def test_full_agreement_passes_the_gate(self) -> None:
        metrics = validate.compute_metrics(
            [row("data", "data"), row("interpretation", "interpretation")])
        self.assertEqual(metrics["overall_agreement"], 1.0)
        self.assertTrue(metrics["gate_passed"])

    def test_unknown_tier_in_the_gold_file_raises(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "gold.csv"
            path.write_text(
                "article_title,tier,paragraph_text\nInvented,2,Text\n",
                encoding="utf-8")
            with patch.object(validate, "THREE_TIER_PATH", path), \
                 self.assertRaises(ValueError):
                validate.load_gold_paragraphs()


if __name__ == "__main__":
    unittest.main()
