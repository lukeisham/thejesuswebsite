#!/usr/bin/env python3
"""Set the Passion margin in the thresholds file that families/export.py reads.

The margin is zero, because measuring it needs article text that the gold set
does not hold.

Usage:
    python scripts/calibrate_passion_margin.py
"""

import json
import logging
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from families.config import THRESHOLDS_PATH

logging.basicConfig(level=logging.INFO, format="%(levelname)s: %(message)s")
logger = logging.getLogger("calibrate_passion_margin")


def main() -> None:
    """Write a zero passion margin, and keep every other value."""
    try:
        thresholds = json.loads(THRESHOLDS_PATH.read_text(encoding="utf-8"))
    except FileNotFoundError:
        thresholds = {}

    thresholds["passion_margin"] = 0

    text = json.dumps(thresholds, indent=2, sort_keys=True)
    THRESHOLDS_PATH.write_text(text + "\n", encoding="utf-8")
    logger.info("Passion margin set to 0 in %s", THRESHOLDS_PATH)


if __name__ == "__main__":
    main()
