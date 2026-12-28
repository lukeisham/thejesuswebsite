"""Smoke tests for scripts/sample_fresh_gold.py."""

import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts import sample_fresh_gold  # noqa: E402

PROSE = " ".join(["word"] * 30)
SHORT = "too short to count"
JUNK = PROSE + " ISBN 978-0-00-000000-0."


class TestSampleFreshGold(unittest.TestCase):

    def test_normalise_drops_case_and_punctuation(self) -> None:
        self.assertEqual(sample_fresh_gold.normalise("Hello,  World!"), "hello world")

    def test_is_prose_rejects_short_and_reference_text(self) -> None:
        self.assertTrue(sample_fresh_gold.is_prose(PROSE))
        self.assertFalse(sample_fresh_gold.is_prose(SHORT))
        self.assertFalse(sample_fresh_gold.is_prose(JUNK))

    def test_select_skips_excluded_titles_and_texts_one_per_article(self) -> None:
        cache = {
            "Kept A": [PROSE, PROSE + " extra"],
            "Excluded": [PROSE + " other"],
            "Kept B": [SHORT, JUNK, PROSE],
        }
        rows = sample_fresh_gold.select_samples(
            cache, {"Excluded"}, set(), "seed", 10)
        self.assertEqual({row["article_title"] for row in rows}, {"Kept A", "Kept B"})
        self.assertEqual(len(rows), 2)
        self.assertTrue(all(row["tier"] == "" and row["notes"] == "" for row in rows))

        excluded_text = sample_fresh_gold.normalise(PROSE)
        rows = sample_fresh_gold.select_samples(
            {"Kept B": [PROSE]}, set(), {excluded_text}, "seed", 10)
        self.assertEqual(rows, [])

    def test_same_seed_gives_same_order(self) -> None:
        cache = {f"Article {n}": [PROSE] for n in range(5)}
        first = sample_fresh_gold.select_samples(cache, set(), set(), "s", 5)
        again = sample_fresh_gold.select_samples(cache, set(), set(), "s", 5)
        self.assertEqual(first, again)

    def test_write_rows_refuses_existing_file(self) -> None:
        rows = [{"article_title": "A", "paragraph_index": "0",
                 "paragraph_text": PROSE, "tier": "", "notes": ""}]
        with tempfile.TemporaryDirectory() as tmp:
            target = Path(tmp) / "out.csv"
            sample_fresh_gold.write_rows(target, rows)
            header = target.read_text(encoding="utf-8").splitlines()[0]
            self.assertEqual(header, '"article_title","paragraph_index",'
                                     '"paragraph_text","tier","notes"')
            with self.assertRaises(FileExistsError):
                sample_fresh_gold.write_rows(target, rows)


if __name__ == "__main__":
    unittest.main()
