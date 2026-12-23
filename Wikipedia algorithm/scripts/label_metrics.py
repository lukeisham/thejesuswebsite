"""Agreement and per-label scores for two lists of labels.

The labeller report, the gate and the head trainers all import these, so each
score has one definition. This module imports no other script, which keeps
those importers free of cycles, and only the standard library, because
jev_pilot_report.py runs without numpy.
"""

from collections import Counter
from statistics import fmean


def accuracy(first: list[str], second: list[str]) -> float:
    return sum(a == b for a, b in zip(first, second)) / len(first)


def cohen_kappa(first: list[str], second: list[str]) -> float:
    """Agreement beyond chance. 1 is perfect, 0 is what chance gives, below 0 is worse.

    Takes any label set: paragraph labels and tier states.
    """
    n = len(first)
    observed = accuracy(first, second)
    counts_a, counts_b = Counter(first), Counter(second)
    expected = sum(counts_a[label] * counts_b[label] for label in set(counts_a) | set(counts_b)) / (n * n)
    return 1.0 if expected == 1 else (observed - expected) / (1 - expected)


def macro_f1(gold: list[str], predicted: list[str]) -> float:
    """Mean F1 over the labels that occur in `gold`. A label never predicted scores 0."""
    scores = []
    for label in sorted(set(gold)):
        hits = sum(g == label == p for g, p in zip(gold, predicted))
        precision = hits / max(predicted.count(label), 1)
        recall = hits / gold.count(label)
        scores.append(0.0 if hits == 0 else 2 * precision * recall / (precision + recall))
    return fmean(scores)


def per_label_recall(gold: list[str], predicted: list[str]) -> dict[str, float]:
    """Recall of each label that occurs in `gold`."""
    return {
        label: round(sum(g == label == p for g, p in zip(gold, predicted)) / gold.count(label), 4)
        for label in sorted(set(gold))
    }
