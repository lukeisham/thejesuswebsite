"""calibrate_families.py must not replace a thresholds file that exists."""

import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))

import calibrate_families


class CalibrateFamiliesTest(unittest.TestCase):
    def test_existing_thresholds_file_is_kept(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "thresholds.yaml"
            path.write_text("measured\n", encoding="utf-8")
            with mock.patch.object(calibrate_families, "THRESHOLDS_YAML_PATH", path):
                with self.assertRaises(SystemExit) as caught:
                    calibrate_families.main()
            self.assertIn("not overwritten", str(caught.exception))
            self.assertEqual(path.read_text(encoding="utf-8"), "measured\n")

    def test_missing_thresholds_file_is_created(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            path = Path(folder) / "thresholds.yaml"
            with mock.patch.object(calibrate_families, "THRESHOLDS_YAML_PATH", path):
                with mock.patch.object(calibrate_families, "load_gold_set", return_value=[]):
                    calibrate_families.main()
            self.assertIn("passion_margin", path.read_text(encoding="utf-8"))


if __name__ == "__main__":
    unittest.main()
