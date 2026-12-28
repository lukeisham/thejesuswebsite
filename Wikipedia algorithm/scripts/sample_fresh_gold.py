#!/usr/bin/env python3
"""Sample paragraphs for a blind gold-set labelling round.

The owner labels these paragraphs without seeing any model label, so the
output file holds only the text and empty tier and notes columns. Articles and
paragraphs already in the three-tier gold set are excluded, so the sample
tests the rules on new text. The ranking is a seeded hash, so the same seed
and cache always give the same sample.

Usage:
    python scripts/sample_fresh_gold.py [--seed SEED] [--count N]

Output: gold-set-fresh-blind.csv. An existing output file is never replaced,
because it may hold the owner's labels.
"""

import argparse
import csv
import hashlib
import json
import re
import sys
from pathlib import Path

ALGORITHM_DIR = Path(__file__).resolve().parents[1]
CACHE_PATH = ALGORITHM_DIR / ".calibrate-fetch-cache.json"
GOLD_PATH = ALGORITHM_DIR / "gold-set-three-tier.csv"
OUTPUT_PATH = ALGORITHM_DIR / "gold-set-fresh-blind.csv"

COLUMNS = ["article_title", "paragraph_index", "paragraph_text", "tier", "notes"]
MIN_WORDS = 25
DEFAULT_SEED = "issue-571-fresh-blind"
DEFAULT_COUNT = 20

# Reference-list text (citations, ISBNs, DOIs, archive notes) is not prose.
REFERENCE_JUNK_RE = re.compile(
    r"\bISBN\b|\bdoi:|\bJSTOR\b|\bOCLC\b|\bRetrieved\b|\bArchived\b|\bpp?\. \d",
)
NON_WORD_RE = re.compile(r"[\W_]+")


def normalise(text: str) -> str:
    """Return lowercase text with punctuation and spacing removed, for matching.

    Args:
        text: Raw paragraph or gold-set text.

    Returns:
        The text as letters and digits joined by single spaces.
    """
    return " ".join(NON_WORD_RE.sub(" ", text.casefold()).split())


def load_excluded(gold_path: Path) -> tuple[set[str], set[str]]:
    """Read the gold set and return the titles and normalised paragraphs it holds.

    Args:
        gold_path: Path to gold-set-three-tier.csv.

    Returns:
        A pair of sets: article titles, and normalised paragraph texts.
    """
    with gold_path.open(encoding="utf-8", newline="") as handle:
        rows = list(csv.DictReader(handle))
    titles = {row["article_title"] for row in rows}
    texts = {normalise(row["paragraph_text"]) for row in rows}
    return titles, texts


def is_prose(text: str) -> bool:
    """Tell whether a paragraph is long enough and is not reference-list text.

    Args:
        text: Candidate paragraph text.

    Returns:
        True when the paragraph has at least MIN_WORDS words and no reference markers.
    """
    if len(text.split()) < MIN_WORDS:
        return False
    return REFERENCE_JUNK_RE.search(text) is None


def rank_key(seed: str, title: str, index: int) -> str:
    """Return the sha256 hex digest that orders candidates for the sample.

    Args:
        seed: Seed text that makes the sample repeatable.
        title: Article title of the candidate.
        index: Paragraph index within the article.

    Returns:
        The hex digest of "seed|title|index".
    """
    return hashlib.sha256(f"{seed}|{title}|{index}".encode("utf-8")).hexdigest()


def select_samples(
    cache: dict[str, list[str]],
    excluded_titles: set[str],
    excluded_texts: set[str],
    seed: str,
    count: int,
) -> list[dict[str, str]]:
    """Pick up to count paragraphs, at most one per article, in hash order.

    Args:
        cache: Map of article title to its list of paragraph texts.
        excluded_titles: Article titles that must not be sampled.
        excluded_texts: Normalised paragraph texts that must not be sampled.
        seed: Seed for the hash ranking.
        count: Number of rows to return.

    Returns:
        Rows with the OUTPUT columns, tier and notes empty.
    """
    candidates = [
        (rank_key(seed, title, index), title, index, text)
        for title, paragraphs in cache.items()
        if title not in excluded_titles
        for index, text in enumerate(paragraphs)
        if is_prose(text) and normalise(text) not in excluded_texts
    ]
    candidates.sort()

    chosen: list[dict[str, str]] = []
    used_titles: set[str] = set()
    for _, title, index, text in candidates:
        if title in used_titles:
            continue
        used_titles.add(title)
        chosen.append({
            "article_title": title,
            "paragraph_index": str(index),
            "paragraph_text": text,
            "tier": "",
            "notes": "",
        })
        if len(chosen) == count:
            break
    return chosen


def write_rows(output_path: Path, rows: list[dict[str, str]]) -> None:
    """Write the sample to a new CSV file, failing if the file already exists.

    Args:
        output_path: Destination CSV path.
        rows: Rows built by select_samples.

    Raises:
        FileExistsError: If output_path already exists, so owner labels are kept.
    """
    with output_path.open("x", encoding="utf-8", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=COLUMNS, quoting=csv.QUOTE_ALL)
        writer.writeheader()
        writer.writerows(rows)


def main() -> None:
    """Parse arguments, build the sample and write the blind labelling file."""
    parser = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    parser.add_argument("--seed", default=DEFAULT_SEED)
    parser.add_argument("--count", type=int, default=DEFAULT_COUNT)
    args = parser.parse_args()

    if OUTPUT_PATH.exists():
        sys.exit(f"refusing to overwrite {OUTPUT_PATH}: it may hold owner labels")

    cache = _load_cache(CACHE_PATH)
    excluded_titles, excluded_texts = load_excluded(GOLD_PATH)
    rows = select_samples(cache, excluded_titles, excluded_texts, args.seed, args.count)
    if len(rows) < args.count:
        sys.exit(f"only {len(rows)} eligible paragraphs, needed {args.count}")

    write_rows(OUTPUT_PATH, rows)
    print(f"wrote {len(rows)} rows to {OUTPUT_PATH}")


def _load_cache(cache_path: Path) -> dict[str, list[str]]:
    """Load the fetch cache JSON, which maps article title to paragraph list.

    Args:
        cache_path: Path to .calibrate-fetch-cache.json.

    Returns:
        The parsed mapping.
    """
    with cache_path.open(encoding="utf-8") as handle:
        return json.load(handle)


if __name__ == "__main__":
    main()
