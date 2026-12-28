#!/usr/bin/env python3
"""Compare Jev, DeepSeek and the human tiers on the hand-labelled gold paragraphs.

Reads the two files that jev_pilot_label.py wrote. Prints accuracy against the
human labels, Cohen's kappa for each pair (kappa corrects for the larger share of
"data" that makes raw accuracy weak), a confusion matrix against the human
labels, and Jev's accuracy by confidence band. Against the human labels it also
prints macro-F1 and the recall of each class.

--gold PATH scores against another three-tier CSV. Every row needs a human tier
(1 or 3), and both label files must have been made from that same gold file.

Usage:
    python3 scripts/jev_pilot_report.py --jev jev.json --deepseek deepseek.json
    python3 scripts/jev_pilot_report.py --jev jev-blind.json --deepseek ds-blind.json --gold blind.csv
"""

import argparse
import json
import sys
from collections import Counter
from pathlib import Path

ALGO_DIR = Path(__file__).resolve().parent.parent
if str(ALGO_DIR) not in sys.path:
    sys.path.insert(0, str(ALGO_DIR))

from scripts.label_metrics import accuracy, cohen_kappa, macro_f1, per_label_recall
from scripts.paragraph_eval import THREE_TIER_PATH, load_three_tier_gold

LABELS = ("data", "interpretation")
# Upper edges of the Jev confidence bands; the last band runs to 1.0.
CONFIDENCE_EDGES = (0.6, 0.8, 0.95)


def confusion(human: list[str], predicted: list[str]) -> dict[tuple[str, str], int]:
    return dict(Counter(zip(human, predicted)))


def accuracy_by_confidence(human: list[str], records: list[dict]) -> list[tuple[str, int, float | None]]:
    """Return (band, paragraphs, accuracy) rows. Accuracy is None for an empty band."""
    bounds = (0.0, *CONFIDENCE_EDGES, 1.0001)
    rows = []
    for low, high in zip(bounds, bounds[1:]):
        hits = [
            record["label"] == gold
            for gold, record in zip(human, records)
            if low <= (record.get("confidence") or 0.0) < high
        ]
        label = f"{low:.2f}-{min(high, 1.0):.2f}"
        rows.append((label, len(hits), sum(hits) / len(hits) if hits else None))
    return rows


def load_labels(path: Path, expected: int, gold_file: str) -> list[dict]:
    """Read one label file. Files written before gold_file existed came from the default gold set."""
    data = json.loads(path.read_text(encoding="utf-8"))
    made_from = data.get("gold_file", THREE_TIER_PATH.name)
    if made_from != gold_file:
        sys.exit(f"{path} was labelled from {made_from}, but this report scores {gold_file}")
    records = data["records"]
    if len(records) != expected:
        sys.exit(f"{path} has {len(records)} records, the gold set has {expected}")
    return records


def print_confusion(title: str, human: list[str], predicted: list[str]) -> None:
    cells = confusion(human, predicted)
    print(f"\n{title} (rows = human, columns = engine)")
    print(f"{'':16}" + "".join(f"{label:>16}" for label in LABELS))
    for gold in LABELS:
        print(f"{gold:16}" + "".join(f"{cells.get((gold, pred), 0):>16}" for pred in LABELS))


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--jev", type=Path, required=True)
    parser.add_argument("--deepseek", type=Path, required=True)
    parser.add_argument("--gold", type=Path, help="three-tier CSV to score against; every tier must be filled")
    args = parser.parse_args()

    gold_file = args.gold.name if args.gold else THREE_TIER_PATH.name
    try:
        gold_rows = load_three_tier_gold(args.gold)
    except ValueError as exc:
        sys.exit(str(exc))
    human = [row["gold_label"] for row in gold_rows]
    jev_records = load_labels(args.jev, len(human), gold_file)
    deepseek_records = load_labels(args.deepseek, len(human), gold_file)
    jev = [r["label"] for r in jev_records]
    deepseek = [r["label"] for r in deepseek_records]

    share = Counter(human)
    print(f"Paragraphs: {len(human)}  human mix: " + ", ".join(f"{k} {share[k]}" for k in LABELS))
    print(f"Always guess 'data': {share['data'] / len(human):.3f}\n")
    print(f"{'Pair':24}{'Accuracy':>10}{'Kappa':>10}")
    for name, first, second in (
        ("Jev vs human", jev, human),
        ("DeepSeek vs human", deepseek, human),
        ("Jev vs DeepSeek", jev, deepseek),
    ):
        print(f"{name:24}{accuracy(first, second):>10.3f}{cohen_kappa(first, second):>10.3f}")

    print(f"\n{'Against human':24}{'Macro-F1':>10}" + "".join(f"{'Recall ' + label:>24}" for label in LABELS))
    for name, predicted in (("Jev", jev), ("DeepSeek", deepseek)):
        recall = per_label_recall(human, predicted)
        shown = "".join(f"{recall[label]:>24.3f}" if label in recall else f"{'n/a':>24}" for label in LABELS)
        print(f"{name:24}{macro_f1(human, predicted):>10.3f}{shown}")

    print_confusion("Jev", human, jev)
    print_confusion("DeepSeek", human, deepseek)

    print("\nJev accuracy by confidence band")
    for band, count, hit_rate in accuracy_by_confidence(human, jev_records):
        shown = "n/a" if hit_rate is None else f"{hit_rate:.3f}"
        print(f"  {band}  paragraphs {count:>3}  accuracy {shown}")

    both_wrong = sum(j != h and d != h for j, d, h in zip(jev, deepseek, human))
    print(f"\nBoth engines differ from the human on {both_wrong} paragraphs.")
    for row, h, j, d in zip(gold_rows, human, jev, deepseek):
        if j != h and d != h:
            print(f"  human {h:14} jev {j:14} deepseek {d:14} {row['article_title']} #{row['paragraph_index']}")


if __name__ == "__main__":
    main()
