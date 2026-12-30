#!/usr/bin/env python3
"""Tests for the rescore-text subcommand (rank_engine.py): paragraph-derived columns are
recomputed, DOM and network columns are kept, and no harvest or network call is made.
All file paths point at a temporary directory; the real data files are never touched."""
import contextlib
import io
import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

_TESTS_DIR = Path(__file__).resolve().parent
_RANK_DIR = (
    _TESTS_DIR.parent.parent
    / "setup" / "SKILLS" / "!TheJesusWebsite-Wikipedia" / "scripts"
)
sys.path.insert(0, str(_RANK_DIR))

import rank_engine

PARAS_A = [
    "Robert Funk wrote a history of the Gospels in this paragraph.",
    "A plain paragraph about the town of Capernaum and its fishing boats.",
]
PARAS_B: list[str] = []
URL_A = "https://en.wikipedia.org/wiki/Article_A"
URL_B = "https://en.wikipedia.org/wiki/Article_B"


def _stored_row(title: str, url: str, **sig_overrides) -> dict:
    """An internal row built the way the pipeline builds one, from a minimal signal dict."""
    sig = {
        "verseCount": 2, "refCount": 3, "journalCount": 0, "bookCount": 0,
        "archSiteHit": False, "paragraph_hits": {},
    }
    sig.update(sig_overrides)
    return rank_engine.row_from_signals(title, url, sig)


class RescoreTextTestCase(unittest.TestCase):
    """Points every output path at a temp folder and makes any harvest call fail loudly."""

    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        root = Path(tmp.name)
        self.algo = root / "Wikipedia algorithm"
        self.algo.mkdir()
        (root / "database").mkdir()
        self.paths = {
            "ALGORITHM_DIR": self.algo,
            "MAIN_CSV": self.algo / "Wikipedia Articles.csv",
            "DETAIL_CSV": self.algo / "Wikipedia Articles - Scoring Detail.csv",
            "BULK_PASTE_TXT": self.algo / "wiki-bulk-paste.txt",
            "BUCKET_LABELS_JSON": self.algo / "bucket-labels.json",
            "VECTOR_FAMILY_SCORES_JSON": self.algo / "vector-family-scores.json",
            "EXPORT_JSON": self.algo / "scoring-export.json",
            "EXPORT_REPO_JSON": root / "database" / "scoring-export.json",
            "_FETCH_CACHE": None,
        }
        for name, value in self.paths.items():
            patcher = mock.patch.object(rank_engine, name, value)
            patcher.start()
            self.addCleanup(patcher.stop)
        for name in ("harvest_one", "harvest_one_with_paragraphs", "_fetch_article_paragraphs"):
            patcher = mock.patch.object(rank_engine, name, side_effect=AssertionError(f"{name} called"))
            patcher.start()
            self.addCleanup(patcher.stop)

    def _write_fixture(self, rows: list[dict], bucket: dict, cache: dict) -> None:
        rank_engine.write_files(rows)
        self.paths["BUCKET_LABELS_JSON"].write_text(json.dumps(bucket), encoding="utf-8")
        (self.algo / ".calibrate-fetch-cache.json").write_text(json.dumps(cache), encoding="utf-8")
        rank_engine._FETCH_CACHE = None

    def _output_files(self) -> list[Path]:
        return [self.paths[name] for name in
                ("MAIN_CSV", "DETAIL_CSV", "BULK_PASTE_TXT", "EXPORT_JSON", "EXPORT_REPO_JSON")]


def _standard_fixture(test: RescoreTextTestCase) -> None:
    """Article A has text and labels, and a stored jesus-seminar count of zero. Article B has no
    text anywhere, and a stored DOM count of 2 that rescore-text must keep."""
    row_a = _stored_row("Article A", URL_A, verseCount=2)
    row_b = _stored_row("Article B", URL_B, verseCount=4, jesusSeminarCount=2, mythicistCount=1)
    bucket = {
        "Article A": {"paragraphs": ["interpretation", "interpretation"],
                      "paragraph_texts": PARAS_A, "tier_state": "unclassifiable"},
        "Article B": {"paragraphs": ["interpretation"],
                      "paragraph_texts": PARAS_B, "tier_state": "unclassifiable"},
    }
    cache = {"Article A": PARAS_A, "Article B": PARAS_B}
    test._write_fixture([row_a, row_b], bucket, cache)


class TestNoHarvest(RescoreTextTestCase):
    def test_rescore_text_recomputes_without_harvest(self) -> None:
        _standard_fixture(self)
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rank_engine.cmd_rescore_text(dry_run=False)
        detail = {d["title"]: d for d in rank_engine.load_detail()}
        self.assertEqual(int(detail["Article A"]["jesus_seminar_hits"]), 1)
        self.assertIn("rescore-text complete", out.getvalue())


class TestEmptyTextKeepsValues(RescoreTextTestCase):
    def test_article_without_text_keeps_stored_row_and_is_logged(self) -> None:
        _standard_fixture(self)
        before = {d["title"]: d for d in rank_engine.load_detail()}
        out = io.StringIO()
        with contextlib.redirect_stdout(out):
            rank_engine.cmd_rescore_text(dry_run=False)
        after = {d["title"]: d for d in rank_engine.load_detail()}
        for column in before["Article B"]:
            if column == "ranking":
                continue
            self.assertEqual(after["Article B"][column], before["Article B"][column], column)
        self.assertEqual(int(after["Article B"]["jesus_seminar_hits"]), 2)
        self.assertIn("KEPT Article B", out.getvalue())

    def test_paragraphs_fall_back_to_bucket_texts(self) -> None:
        bucket = {"Article A": {"paragraphs": [], "paragraph_texts": PARAS_A}}
        self.assertEqual(rank_engine.paragraphs_for_article("Article A", {}, bucket), PARAS_A)
        empty_bucket = {"Article A": {"paragraphs": [], "paragraph_texts": PARAS_B}}
        self.assertEqual(rank_engine.paragraphs_for_article("Article A", {"Article A": PARAS_B}, empty_bucket), [])


class TestChangedLabel(RescoreTextTestCase):
    def test_changed_label_moves_only_text_derived_columns(self) -> None:
        base = _stored_row("Article A", URL_A)
        labels_v1 = ["interpretation", "interpretation"]
        labels_v2 = ["data", "interpretation"]
        row1 = rank_engine.rescore_text_row(
            base, PARAS_A, {"Article A": {"paragraphs": labels_v1}}, None)
        row2 = rank_engine.rescore_text_row(
            row1, PARAS_A, {"Article A": {"paragraphs": labels_v2}}, None)
        changed = {c for c in rank_engine.COMPARED_COLUMNS if row1[c] != row2[c]}
        self.assertIn("jesus_seminar_mult", changed)
        self.assertEqual(row1["jesus_seminar_mult"], 0.5)
        self.assertEqual(row2["jesus_seminar_mult"], 2.0)
        self.assertLessEqual(changed, rank_engine.TEXT_DERIVED_COLUMNS | {"net_score"})
        for column in ("verse_count", "ref_count", "manuscript_hits", "data_interp_tier", "arch_site"):
            self.assertEqual(row1[column], row2[column], column)


class TestNewTier(RescoreTextTestCase):
    def test_tier_in_the_label_file_replaces_the_stored_tier(self) -> None:
        stored = _stored_row("Article A", URL_A, dataInterpPending=True)
        row = rank_engine.rescore_text_row(
            stored, PARAS_A,
            {"Article A": {"paragraphs": ["data", "interpretation"], "tier_state": "clear_split"}}, None)
        self.assertEqual(row["data_interp_tier"], "clear_split")
        self.assertEqual(row["data_interp_split_contribution"], 10)
        self.assertFalse(row["data_interp_pending"])
        without_tier = rank_engine.rescore_text_row(
            stored, PARAS_A, {"Article A": {"paragraphs": ["data", "interpretation"]}}, None)
        self.assertEqual(without_tier["data_interp_tier"], "unclassifiable")
        self.assertEqual(row["net_score"], without_tier["net_score"] + 10)


class TestDryRun(RescoreTextTestCase):
    def test_dry_run_reports_changes_and_writes_nothing(self) -> None:
        _standard_fixture(self)
        before = {p: p.read_bytes() for p in self._output_files()}
        out = io.StringIO()
        with mock.patch.object(rank_engine, "write_files", side_effect=AssertionError("written")):
            with contextlib.redirect_stdout(out):
                rank_engine.cmd_rescore_text(dry_run=True)
        self.assertEqual({p: p.read_bytes() for p in self._output_files()}, before)
        self.assertIn("rows with a changed column: 1", out.getvalue())
        self.assertIn("Dry run: nothing written.", out.getvalue())


if __name__ == "__main__":
    unittest.main()
