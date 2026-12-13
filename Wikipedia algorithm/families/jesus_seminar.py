"""Jesus-Seminar vector family.

Detects Jesus-Seminar-affiliated framing (critical-but-historicist scholarship
presented as settled rather than contested). Uses a fixed name list (Funk,
Crossan, Borg) for count. Same arithmetic as mythicist with a lighter name cap.
Placement multiplier and imbalance surcharge apply.

Signed arithmetic and caps live in config.py. Worst case is JESUS_SEMINAR_MAX
(-14): a name cap of -6 doubled, then the -2 imbalance surcharge.
"""

import logging

from .config import (
    JESUS_SEMINAR_NAMES,
    JESUS_SEMINAR_PER_AUTHOR,
    JESUS_SEMINAR_NAME_CAP,
    JESUS_SEMINAR_MAX,
    IMBALANCE_SURCHARGE,
    PLACEMENT_DATA_MULTIPLIER,
    PLACEMENT_INTERP_MULTIPLIER,
    t_fire_default,
)
from .stores import load_family_store
from .similarity_mapper import score_span
from .combination_functions.shape_b import shape_b_score
from .text_utils import find_names

logger = logging.getLogger(__name__)

FAMILY_NAME = "jesus-seminar"


def score(
    article_text: str,
    paragraph_labels: list[str],
    balanced_debate_score: int,
    embedder,
    store=None,
    t_fire: float = t_fire_default,
) -> dict:
    """Score an article for Jesus-Seminar framing.

    Args:
        article_text: Full article body text.
        paragraph_labels: Per-paragraph section labels ('data', 'interpretation', etc.).
        balanced_debate_score: The balanced-debate family's contribution.
        embedder: Shared Embedder instance.
        store: Pre-loaded VectorStore. Loaded if not provided.
        t_fire: Fire threshold.

    Returns:
        Dict with contribution and breakdown.
    """
    text_lower = article_text.lower()
    names_found = find_names(text_lower, JESUS_SEMINAR_NAMES)
    name_count = len(names_found)

    if name_count == 0:
        return _zero_result()

    multiplier = _compute_placement_multiplier(paragraph_labels)

    # Query vector store.
    framing_fires = False
    if store is None:
        store = load_family_store(FAMILY_NAME, embedder)

    if store is not None and store.is_built:
        result = score_span(article_text, store, embedder, t_fire=t_fire)
        framing_fires = result["fires"]

    # Shape B with signed Jesus-Seminar weight and name cap. The name cap is a total.
    sb = shape_b_score(
        name_count=name_count,
        per_name_weight=JESUS_SEMINAR_PER_AUTHOR,
        name_cap=JESUS_SEMINAR_NAME_CAP,
        total_cap=JESUS_SEMINAR_MAX,
        placement_multiplier=multiplier,
        balanced_debate_score=balanced_debate_score,
        imbalance_surcharge=IMBALANCE_SURCHARGE,
    )

    contribution = max(sb["contribution"], JESUS_SEMINAR_MAX)

    return {
        "contribution": contribution,
        "name_count": name_count,
        "names_found": names_found,
        "placement_multiplier": multiplier,
        "framing_store_fires": framing_fires,
        "imbalance_applied": sb["imbalance_applied"],
    }


def _compute_placement_multiplier(paragraph_labels: list[str]) -> float:
    """Simplified placement multiplier from paragraph labels."""
    if not paragraph_labels:
        return PLACEMENT_INTERP_MULTIPLIER
    non_interp = len(paragraph_labels) - paragraph_labels.count("interpretation")
    return PLACEMENT_DATA_MULTIPLIER if non_interp > 0 else PLACEMENT_INTERP_MULTIPLIER


def _zero_result() -> dict:
    return {
        "contribution": 0,
        "name_count": 0,
        "names_found": [],
        "placement_multiplier": 1.0,
        "framing_store_fires": False,
        "imbalance_applied": False,
    }
