"""Smoke test for the article titles that scripts/llm_label_corpus.py reads."""

import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from scripts import llm_label_corpus  # noqa: E402


class TestLoadCorpusTitles(unittest.TestCase):

    def test_restores_the_comma_of_a_title(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            csv_path = Path(folder) / "articles.csv"
            csv_path.write_text(
                "title,url,ranking\nAnna - mother of Ben,https://example.test/a,1\n"
                "Cana,https://example.test/b,2\n", encoding="utf-8")
            with patch.object(llm_label_corpus, "ARTICLES_CSV_PATH", csv_path):
                titles = [row["title"] for row in llm_label_corpus.load_corpus_titles()]
        self.assertEqual(titles, ["Anna, mother of Ben", "Cana"])


if __name__ == "__main__":
    unittest.main()
