"""Smoke tests for classifier/stores.py with invented vectors."""

import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

from classifier import stores
from classifier.config import STORE_NAMES
from classifier.tests.fakes import HashEmbedder

EXEMPLARS = [
    {"id": "a", "text": "invented one", "type": "positive"},
    {"id": "b", "text": "invented two", "type": "negative"},
]


class TestStores(unittest.TestCase):
    def setUp(self) -> None:
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        patcher = patch.object(stores, "VECTOR_STORES_DIR", self.tmp / "stores")
        patcher.start()
        self.addCleanup(patcher.stop)

    def test_vector_store_reloads_what_it_saved(self) -> None:
        embedder = HashEmbedder()
        store = stores.VectorStore("register", embedder.dim, self.tmp)
        store.add_exemplars(EXEMPLARS, embedder)
        store.save()
        reloaded = stores.VectorStore("register", embedder.dim, self.tmp)
        best = reloaded.search(embedder.embed("invented two"), k=1)[0]
        self.assertEqual(best["id"], "b")

    def test_empty_store_returns_no_results(self) -> None:
        store = stores.VectorStore("register", HashEmbedder.dim, self.tmp)
        self.assertEqual(store.search(HashEmbedder().embed("x")), [])

    def test_store_manager_builds_and_queries_every_store(self) -> None:
        for name in STORE_NAMES:
            (self.tmp / f"{name}-positive.jsonl").write_text(
                json.dumps(EXEMPLARS[0]) + "\n", encoding="utf-8")
        manager = stores.StoreManager(HashEmbedder())
        with self.assertLogs(stores.logger, "WARNING"):  # no negative files
            manager.build_all(self.tmp)
        results = manager.query_all_batch(["invented one"])[0]
        self.assertEqual({n: r[0]["id"] for n, r in results.items()},
                         dict.fromkeys(STORE_NAMES, "a"))


if __name__ == "__main__":
    unittest.main()
