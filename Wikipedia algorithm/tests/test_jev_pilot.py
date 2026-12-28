#!/usr/bin/env python3
"""Smoke tests for the Jev pilot scripts: parsing of both engines and the confidence bands."""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_ALGO_DIR = Path(__file__).resolve().parent.parent
if str(_ALGO_DIR) not in sys.path:
    sys.path.insert(0, str(_ALGO_DIR))

from scripts import jev_pilot_label, jev_pilot_report, llm_prompts
from scripts.paragraph_eval import load_three_tier_gold

BLIND_CSV = (
    '"article_title","paragraph_index","paragraph_text","tier","notes"\n'
    '"Blind article",0,"A paragraph about a manuscript.",,""\n'
    '"Blind article",1,"A paragraph about what scholars believe.",,""\n'
)

# Cue words that both labellers must be told (wikipedia-ranking-pipeline.md, row 10).
SHARED_CUES = (
    "observes",
    "notes",
    "interpretive school",
    "ancient Christian tradition",
    "unanimously recognized",
    "modern scholar",
    "AD 451",
)


def missing_cues(text: str) -> list[str]:
    flat = " ".join(text.split())
    return [cue for cue in SHARED_CUES if cue not in flat]


class TestRubricAndJevCriteriaAgree(unittest.TestCase):
    def test_both_rule_sets_hold_every_shared_cue(self) -> None:
        self.assertEqual(missing_cues(llm_prompts.RUBRIC), [])
        self.assertEqual(missing_cues(jev_pilot_label.JEV_CRITERIA["interpretation"] + jev_pilot_label.JEV_CRITERIA["data"]), [])

    def test_a_dropped_cue_is_reported(self) -> None:
        self.assertEqual(missing_cues(llm_prompts.RUBRIC.replace("observes", "")), ["observes"])


class TestJevParsing(unittest.TestCase):
    def test_parse_jev_answer_reads_choice_and_probabilities(self):
        response = {
            "answers": {
                "tier": {
                    "type": "choice",
                    "choice": "close",
                    "confidence": 0.9,
                    "probabilities": {"data": 0.05, "close": 0.9, "interpretation": 0.05},
                }
            }
        }
        parsed = jev_pilot_label.parse_jev_answer(response)
        self.assertEqual(parsed["label"], "close")
        self.assertEqual(parsed["confidence"], 0.9)

    def test_parse_deepseek_labels_returns_empty_on_bad_json(self):
        good = {"choices": [{"message": {"content": '{"labels": ["Data", "close"]}'}}]}
        bad = {"choices": [{"message": {"content": "not json"}}]}
        self.assertEqual(jev_pilot_label.parse_deepseek_labels(good), ["data", "close"])
        self.assertEqual(jev_pilot_label.parse_deepseek_labels(bad), [])


class TestCorpusRows(unittest.TestCase):
    def test_corpus_rows_carry_title_index_and_text(self):
        rows = jev_pilot_label.load_corpus_rows()
        self.assertGreater(len(rows), 0)
        self.assertEqual(set(rows[0]), {"article_title", "paragraph_index", "text"})
        self.assertEqual(rows[0]["paragraph_index"], 0)


class TestConfidenceBands(unittest.TestCase):
    def test_accuracy_by_confidence_puts_each_record_in_one_band(self):
        records = [{"label": "data", "confidence": 0.5}, {"label": "close", "confidence": 0.99}]
        rows = jev_pilot_report.accuracy_by_confidence(["data", "data"], records)
        self.assertEqual(sum(count for _, count, _ in rows), 2)


class TestGoldFiles(unittest.TestCase):
    def setUp(self) -> None:
        self._tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self._tmp.name)

    def tearDown(self) -> None:
        self._tmp.cleanup()

    def write(self, name: str, text: str) -> Path:
        path = self.dir / name
        path.write_text(text, encoding="utf-8")
        return path

    def test_default_gold_still_loads_with_filled_tiers(self):
        rows = load_three_tier_gold()
        self.assertGreater(len(rows), 0)
        self.assertEqual({r["gold_label"] for r in rows} - {"data", "interpretation"}, set())

    def test_blind_file_loads_with_no_gold_label_when_blank_allowed(self):
        rows = load_three_tier_gold(self.write("blind.csv", BLIND_CSV), allow_blank_tier=True)
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(r["gold_label"] is None for r in rows))

    def test_blank_tier_raises_for_scoring(self):
        with self.assertRaisesRegex(ValueError, "tier is blank"):
            load_three_tier_gold(self.write("blind.csv", BLIND_CSV))

    def test_jev_request_and_records_carry_no_tier(self):
        rows = load_three_tier_gold(self.write("blind.csv", BLIND_CSV), allow_blank_tier=True)
        body = jev_pilot_label.build_jev_body(rows[0])
        self.assertNotIn("tier", json.dumps(body["state"]))
        self.assertEqual(body["state"], {"article": "Blind article", "paragraph": rows[0]["text"]})
        results = [{"label": "data", "confidence": 0.9, "probabilities": None}] * 2
        records = jev_pilot_label.build_records(rows, results)
        self.assertEqual(
            set(records[0]),
            {"article_title", "paragraph_index", "label", "confidence", "probabilities"},
        )

    def test_gold_run_refuses_to_overwrite_an_existing_output(self):
        existing = self.write("jev.json", "{}")
        argv = ["jev_pilot_label.py", "--engine", "jev", "--gold", str(self.write("blind.csv", BLIND_CSV)),
                "--output", str(existing)]
        with mock.patch.object(sys, "argv", argv), self.assertRaisesRegex(SystemExit, "already exists"):
            jev_pilot_label.main()
        self.assertEqual(existing.read_text(encoding="utf-8"), "{}")

    def test_report_rejects_labels_made_from_another_gold_file(self):
        path = self.write("jev.json", json.dumps({"gold_file": "other.csv", "records": []}))
        with self.assertRaisesRegex(SystemExit, "was labelled from other.csv"):
            jev_pilot_report.load_labels(path, 0, "blind.csv")

    def test_report_exits_with_message_on_blank_tier(self):
        argv = ["jev_pilot_report.py", "--jev", "x.json", "--deepseek", "y.json",
                "--gold", str(self.write("blind.csv", BLIND_CSV))]
        with mock.patch.object(sys, "argv", argv), self.assertRaisesRegex(SystemExit, "tier is blank"):
            jev_pilot_report.main()

    def test_report_prints_macro_f1_and_recall_for_each_engine(self):
        gold = self.write("scored.csv", BLIND_CSV.replace(',,""', ',1,""', 1).replace(',,""', ',3,""', 1))
        paths = {}
        for engine, labels in (("jev", ["data", "data"]), ("deepseek", ["data", "interpretation"])):
            payload = {"gold_file": gold.name, "records": [{"label": label} for label in labels]}
            paths[engine] = str(self.write(f"{engine}.json", json.dumps(payload)))
        argv = ["jev_pilot_report.py", "--jev", paths["jev"], "--deepseek", paths["deepseek"], "--gold", str(gold)]
        out = io.StringIO()
        with mock.patch.object(sys, "argv", argv), contextlib.redirect_stdout(out):
            jev_pilot_report.main()
        table = out.getvalue().split("Against human")[1].splitlines()
        self.assertEqual(table[1].split(), ["Jev", "0.333", "1.000", "0.000"])
        self.assertEqual(table[2].split(), ["DeepSeek", "1.000", "1.000", "1.000"])


if __name__ == "__main__":
    unittest.main()
