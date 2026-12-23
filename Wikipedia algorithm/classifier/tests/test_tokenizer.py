"""Smoke tests for classifier/tokenizer.py against the vendored vocabulary."""

import tempfile
import unittest
from pathlib import Path

from classifier.tokenizer import WordPieceTokenizer


class TestTokenizer(unittest.TestCase):
    def test_encode_wraps_and_pads(self) -> None:
        tokenizer = WordPieceTokenizer()
        encoded = tokenizer.encode("The house.", max_length=8)
        ids = encoded["input_ids"][0].tolist()
        self.assertEqual(ids[0], tokenizer.cls_id)
        self.assertEqual(ids[4], tokenizer.sep_id)
        self.assertEqual(encoded["attention_mask"][0].tolist(), [1] * 5 + [0] * 3)

    def test_missing_vocabulary_raises(self) -> None:
        with tempfile.TemporaryDirectory() as tmp:
            with self.assertRaises(FileNotFoundError):
                WordPieceTokenizer(Path(tmp) / "vocab.txt")


if __name__ == "__main__":
    unittest.main()
