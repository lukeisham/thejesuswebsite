"""Smoke tests for families/stores.py with invented exemplars."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from classifier.tests.fakes import HashEmbedder
from families import stores


class TestFamilyStores(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        patcher = patch.object(stores, "VECTOR_STORES_DIR", self.tmp / "stores")
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_built_store_loads_again(self) -> None:
        exemplar = {"id": "a", "text": "invented", "type": "positive"}
        (self.tmp / "jesus-seminar-positive.jsonl").write_text(
            json.dumps(exemplar) + "\n", encoding="utf-8")
        embedder = HashEmbedder()
        with self.assertLogs(stores.logger, "WARNING"):  # no negative file
            stores.build_family_store("jesus-seminar", embedder, self.tmp)
        self.assertEqual(
            stores.load_family_store("jesus-seminar", embedder).size, 1)

    def test_unknown_family_raises(self) -> None:
        with self.assertRaises(ValueError):
            stores.build_family_store("invented", HashEmbedder(), self.tmp)


if __name__ == "__main__":
    unittest.main()
