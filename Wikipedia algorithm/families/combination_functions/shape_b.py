"""Shape B: list counts with modifiers.

Takes a fixed-name-list count, applies the placement multiplier from the
classifier's paragraph labels (×2 outside interpretation, ×0.5
interpretation-only), then the imbalance surcharge (−2 if balanced-debate = 0).
Truncates fractional results toward zero.

All caps and weights are signed. Penalty families pass negative values, so
the clamps work in the penalty direction.

Used by: mythicist_framing.py, jesus_seminar.py. Their signed constants live
in config.py; a sign error in either place flips every penalty to a bonus.
"""

import math


def shape_b_score(
    name_count: int,
    per_name_weight: int,
    name_cap: int,
    total_cap: int,
    placement_multiplier: float,
    balanced_debate_score: int,
    imbalance_surcharge: int = -2,
) -> dict:
    """Compute a Shape B contribution from name-list counts plus modifiers.

    Order of operations:
      1. Multiply the name count by the per-name weight.
      2. Clamp that sum at the name cap (signed: a positive cap clamps from
         above, a negative cap clamps from below).
      3. Apply the placement multiplier.
      4. Truncate toward zero.
      5. Clamp at the total cap (signed, same direction rule).
      6. Apply the imbalance surcharge if balanced-debate = 0.

    Args:
        name_count: Number of distinct named authors detected.
        per_name_weight: Signed points per named author (negative for penalties).
        name_cap: Signed cap on the summed per-name contribution. Zero means no cap.
        total_cap: Signed cap on the contribution after truncation. Zero means no cap.
        placement_multiplier: ×2 outside interpretation, ×0.5 interpretation-only.
        balanced_debate_score: The balanced-debate family's contribution (0 = no debate).
        imbalance_surcharge: Signed extra amount added when balanced-debate = 0.

    Returns:
        Dict with:
            contribution (int): Final capped + surcharged contribution.
            name_count (int): Number of distinct names detected.
            raw_sum (int): Raw per-name sum after name_cap.
            after_placement (float): After placement multiplier, before truncation.
            after_truncation (int): After truncation toward zero.
            imbalance_applied (bool): Whether surcharge was applied.
    """
    raw_sum = name_count * per_name_weight
    if name_cap > 0:
        raw_sum = min(raw_sum, name_cap)
    elif name_cap < 0:
        raw_sum = max(raw_sum, name_cap)

    after_placement = raw_sum * placement_multiplier

    # Truncate toward zero: floor for positives, ceil for negatives.
    if after_placement > 0:
        after_truncation = math.floor(after_placement)
    elif after_placement < 0:
        after_truncation = math.ceil(after_placement)
    else:
        after_truncation = 0

    if total_cap != 0:
        if total_cap > 0:
            after_truncation = min(after_truncation, total_cap)
        else:
            after_truncation = max(after_truncation, total_cap)

    contribution = after_truncation
    imbalance_applied = False

    if balanced_debate_score == 0:
        contribution += imbalance_surcharge
        imbalance_applied = True

    return {
        "contribution": contribution,
        "name_count": name_count,
        "raw_sum": raw_sum,
        "after_placement": round(after_placement, 4),
        "after_truncation": after_truncation,
        "imbalance_applied": imbalance_applied,
    }
