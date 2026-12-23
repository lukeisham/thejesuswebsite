#!/usr/bin/env python3
"""Make the raw Jev labels the live labels of the data/interpretation split.

Run from the "Wikipedia algorithm" directory:

    .venv/bin/python scripts/import_jev_labels.py
"""

import argparse
import json
import sys
from pathlib import Path

ALGO_DIR = Path(__file__).resolve().parents[1]
if str(ALGO_DIR) not in sys.path:
    sys.path.insert(0, str(ALGO_DIR))

from classifier.config import BUCKET_LABELS_PATH  # noqa: E402
from classifier.export import validate_bucket_labels  # noqa: E402
from classifier.llm_labels import (  # noqa: E402
    DEFAULT_CORPUS_PATH,
    build_llm_bucket_entry,
)
from scripts.llm_label_corpus import content_hash, load_fetch_cache  # noqa: E402
from scripts.train_agreement_head import group_jev_labels  # noqa: E402

RAW_LABELS_PATH = ALGO_DIR / "jev-corpus.json"
# Names the labelling rubric of the raw file; llm_label_corpus.py writes its own
# prompt_version, so the two label sets stay distinguishable.
PROMPT_VERSION = "jev-ad451"


def build_corpus(raw: dict, fetch_cache: dict[str, list[str]]) -> dict:
    """Convert raw Jev output into the labels-corpus.json format.

    Raises:
        ValueError: If a paragraph is repeated or skipped, or if the labels
            of an article do not match its paragraphs in the fetch cache.
    """
    records = {(r["article_title"], r["paragraph_index"]): r for r in raw["records"]}
    if len(records) != len(raw["records"]):
        raise ValueError("The Jev file labels a paragraph more than once.")
    grouped = group_jev_labels(records)

    # An article with no paragraphs has nothing to label, so it may be absent.
    unlabelled = [t for t, paragraphs in fetch_cache.items() if paragraphs and t not in grouped]
    if unlabelled:
        raise ValueError(f"No Jev labels for {unlabelled}.")

    articles = {}
    for title, labels in grouped.items():
        paragraphs = fetch_cache.get(title, [])
        if len(labels) != len(paragraphs):
            raise ValueError(
                f"{title!r}: {len(labels)} Jev labels, {len(paragraphs)} fetched paragraphs.")
        # chunks_ok and chunks_error keep the shape that llm_label_corpus.py writes.
        articles[title] = {
            "labels": labels,
            "chunks_ok": 1,
            "chunks_error": 0,
            "content_hash": content_hash("\n\n".join(paragraphs)),
        }
    return {
        "model_id": raw["model"],
        "prompt_version": PROMPT_VERSION,
        "stats": {
            "articles_labelled": len(articles),
            "total_paragraphs": len(records),
            "articles_with_errors": 0,
        },
        "articles": articles,
    }


def rebuild_bucket_labels(
    corpus: dict, bucket: dict[str, dict], fetch_cache: dict[str, list[str]],
) -> dict[str, dict]:
    """Replace the entry of each labelled article in bucket-labels.json.

    Does what classifier/export.py does for a labelled article, without the
    ONNX model: the embedding classifier's state is carried over from the old
    entry, and unlabelled entries stay as they are.

    Raises:
        ValueError: If an old label-sourced entry has no new labels, or if the
            result does not pass validate_bucket_labels().
    """
    stale = [t for t, e in bucket.items()
             if e["label_source"] == "llm" and t not in corpus["articles"]]
    if stale:
        raise ValueError(f"bucket-labels.json holds labels with no source now: {stale}")

    rebuilt = dict(bucket)
    for title, article in corpus["articles"].items():
        entry = build_llm_bucket_entry(title, article["labels"], fetch_cache)
        old = bucket.get(title, {})
        # A fallback entry's own tier_state is the embedding classifier's state.
        state_key = "embedding_tier_state" if old.get("label_source") == "llm" else "tier_state"
        rebuilt[title] = {
            **entry,
            "label_source": "llm",
            "embedding_tier_state": old.get(state_key),
        }
    errors = validate_bucket_labels(rebuilt)
    if errors:
        raise ValueError(f"Invalid bucket labels: {errors[:5]}")
    return rebuilt


def _write_json(path: Path, payload: dict) -> None:
    path.write_text(json.dumps(payload, indent=2, ensure_ascii=False), encoding="utf-8")


def main() -> None:
    """Write labels-corpus.json and bucket-labels.json from the raw Jev labels."""
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--jev-labels", type=Path, default=RAW_LABELS_PATH)
    args = parser.parse_args()

    fetch_cache = load_fetch_cache()
    try:
        raw = json.loads(args.jev_labels.read_text(encoding="utf-8"))
        corpus = build_corpus(raw, fetch_cache)
        bucket = json.loads(BUCKET_LABELS_PATH.read_text(encoding="utf-8"))
        rebuilt = rebuild_bucket_labels(corpus, bucket, fetch_cache)
    except (FileNotFoundError, ValueError) as error:
        sys.exit(f"Jev import failed: {error}")

    _write_json(DEFAULT_CORPUS_PATH, corpus)
    _write_json(BUCKET_LABELS_PATH, rebuilt)
    print(f"Wrote {len(corpus['articles'])} articles to {DEFAULT_CORPUS_PATH.name}; "
          f"{BUCKET_LABELS_PATH.name} holds {len(rebuilt)} entries.")


if __name__ == "__main__":
    main()
