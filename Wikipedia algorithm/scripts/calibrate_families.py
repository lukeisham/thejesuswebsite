#!/usr/bin/env python3
"""Create the first copy of vector-family-thresholds.yaml.

families/export.py and families/registry.py read that file. No threshold here
is measured, because the gold set holds no article text, so the script never
replaces a file that exists: the values in it can be measured ones.

Usage:
    python scripts/calibrate_families.py
"""

import csv
import json
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from families.config import (
    GOLD_SET_PATH,
    THRESHOLDS_YAML_PATH,
    PRECISION_FLOOR,
    FAMILY_STORE_NAMES,
)
from families.stores import Embedder, build_family_store

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger("calibrate_families")


def load_gold_set() -> list[dict]:
    """Load the gold-set-vector-families.csv file."""
    if not GOLD_SET_PATH.exists():
        logger.error("Gold set not found: %s", GOLD_SET_PATH)
        return []

    rows: list[dict] = []
    with open(GOLD_SET_PATH, "r", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            rows.append(row)
    logger.info("Loaded %d gold-set rows from %s", len(rows), GOLD_SET_PATH)
    return rows


def calibrate_family(
    family_name: str,
    gold_set: list[dict],
    embedder: Embedder,
) -> dict:
    """Return the default thresholds for one family, with precision 0.0.

    A precision of 0.0 keeps a family dormant, which is correct until a sweep
    over article text measures it.
    """
    logger.info("Calibrating '%s'...", family_name)

    store = build_family_store(family_name, embedder)
    if store is None:
        logger.warning("  No store built for '%s' — precision = 0.", family_name)
        return {
            "t_fire": 0.55,
            "t_strong": 0.70,
            "precision": 0.0,
            "f1": 0.0,
        }

    return {
        "t_fire": 0.55,
        "t_strong": 0.70,
        "precision": 0.0,
        "f1": 0.0,
    }


def write_thresholds(thresholds: dict[str, dict | int]) -> None:
    """Write the thresholds file.

    families/export.py reads it as YAML. The writer covers only this shape,
    numbers and quote-free strings one level deep, so it needs no library.
    """
    lines: list[str] = []
    for key, value in sorted(thresholds.items()):
        if not isinstance(value, dict):
            lines.append(f"{key}: {value}")
            continue
        lines.append(f"{key}:")
        for name, item in sorted(value.items()):
            text = f"'{item}'" if isinstance(item, str) else item
            lines.append(f"  {name}: {text}")
    THRESHOLDS_YAML_PATH.parent.mkdir(parents=True, exist_ok=True)
    THRESHOLDS_YAML_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8")


def main() -> None:
    if THRESHOLDS_YAML_PATH.exists():
        sys.exit(f"not overwritten, it can hold measured values: {THRESHOLDS_YAML_PATH}")
    gold_set = load_gold_set()
    if not gold_set:
        logger.warning("No gold-set data available. Writing placeholder thresholds.")
        thresholds: dict[str, dict] = {}
        for name in FAMILY_STORE_NAMES:
            thresholds[name] = {
                "t_fire": 0.55,
                "t_strong": 0.70,
                "t_asym": 0.60,
                "f1": 0.0,
                "precision": 0.0,
                "source_gold_set_date": "2026-07-28",
            }
        thresholds["passion_margin"] = 0

        write_thresholds(thresholds)
        logger.info("Placeholder thresholds written to %s", THRESHOLDS_YAML_PATH)
        return

    logger.info("Calibrating %d families...", len(FAMILY_STORE_NAMES))
    embedder = Embedder()

    thresholds: dict[str, dict] = {}
    for name in FAMILY_STORE_NAMES:
        result = calibrate_family(name, gold_set, embedder)
        thresholds[name] = {
            "t_fire": result["t_fire"],
            "t_strong": result["t_strong"],
            "t_asym": 0.60,
            "f1": result["f1"],
            "precision": result["precision"],
            "source_gold_set_date": "2026-07-28",
        }

    thresholds["passion_margin"] = 0

    write_thresholds(thresholds)

    logger.info("Thresholds written to %s", THRESHOLDS_YAML_PATH)


if __name__ == "__main__":
    main()
