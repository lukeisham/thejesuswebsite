"""families/export.py must use the measured thresholds, or fail."""

import json
import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from families import export
from families.config import PRECISION_FLOOR, THRESHOLDS_PATH


class LoadThresholdsTest(unittest.TestCase):
    def test_tracked_file_loads_its_measured_values(self) -> None:
        family = export._load_thresholds(THRESHOLDS_PATH)["literary-analysis"]
        self.assertGreaterEqual(family["precision"], PRECISION_FLOOR)

    def test_missing_file_gives_defaults(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            self.assertEqual(export._load_thresholds(Path(folder) / "none.json"), {})

    def test_broken_file_raises(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "broken.json"
            path.write_text("{", encoding="utf-8")
            with self.assertRaises(json.JSONDecodeError):
                export._load_thresholds(path)


if __name__ == "__main__":
    unittest.main()
