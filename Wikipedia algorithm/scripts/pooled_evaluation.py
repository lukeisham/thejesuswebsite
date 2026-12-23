"""Score every article with a head that never trained on it.

train_agreement_head.py calls this. The folds come from
train_paragraph_head.fold_numbers(), and every prediction here must use the
same folds as the fit: a head that scores its own training article inflates
the pooled numbers with no error. This module takes the training copies of the
articles as an argument and does not import the trainer, which imports it.
"""

import logging
from collections import Counter
from dataclasses import dataclass

import numpy as np

from calibrate import _title_split_fraction
from classifier.paragraph_head import ParagraphHead
from scripts.gate_metrics import gate_candidates
from scripts.head_training import assign_folds
from scripts.train_paragraph_head import (
    CV_SEED,
    Article,
    choose_config,
    cross_validate,
    fold_numbers,
    out_of_fold_heads,
    predict_article_labels,
    predicted_states,
    tier_states,
)

# The logger of the calling script, so its output keeps one name.
logger = logging.getLogger("train-agreement-head")

TOP_CONFIGS_SHOWN = 5


@dataclass(frozen=True, slots=True)
class PooledEvaluation:
    """The pooled settings, their fold heads, and the scores for the result file."""

    chosen: dict
    fold_heads: list[ParagraphHead]
    report: dict


def out_of_fold_states(
    articles: list[Article], heads: list[ParagraphHead], t_sep: float,
) -> list[str]:
    """Tier state of each article from the fold head that never saw it."""
    folds = fold_numbers(articles)
    predicted = {a.title: predict_article_labels(heads[f], a) for a, f in zip(articles, folds)}
    return predicted_states(articles, predicted, t_sep)


def out_of_fold_paragraph_labels(
    titles: list[str], embeddings: np.ndarray, heads: list[ParagraphHead],
) -> list[str]:
    """Label of each paragraph from the fold head that never saw its article.

    `titles` holds the article title of each row of `embeddings`.
    """
    folds = assign_folds([_title_split_fraction(t, CV_SEED) for t in titles], len(heads))
    return [heads[f].predict_labels(embeddings[i:i + 1])[0] for i, f in enumerate(folds)]


def top_configs(cv_rows: list[dict]) -> list[dict]:
    """The best settings by pooled kappa, with the rows' tier accuracy beside it."""
    ranked = sorted(
        cv_rows, key=lambda r: (-r["cv_kappa"], r["interp_offset"], r["t_sep"]))
    return ranked[:TOP_CONFIGS_SHOWN]


def evaluate_pooled(
    articles: list[Article],
    fit_articles: list[Article],
    old_head: ParagraphHead,
    old_t_sep: float,
) -> PooledEvaluation:
    """Cross-validate over all articles and score each one out of fold.

    `fit_articles` are the copies of `articles` whose labels train the heads,
    under the same titles. `articles` keep the gold states that are scored.
    """
    rows = cross_validate(fit_articles)
    chosen = choose_config(rows)
    logger.info("Pooled-chosen settings: %s", chosen)
    fold_heads = out_of_fold_heads(
        fit_articles, chosen["c"], chosen["class_weight"], chosen["interp_offset"])
    gold = [a.gold_state for a in articles]
    report = {
        "new_head": gate_candidates(
            gold, out_of_fold_states(articles, fold_heads, chosen["t_sep"])),
        "old_head": gate_candidates(gold, tier_states(old_head, articles, old_t_sep)),
        "always_clear_split": gate_candidates(gold, ["clear_split"] * len(articles)),
        "gold_state_mix": dict(Counter(gold)),
        "top_configs": top_configs(rows),
    }
    return PooledEvaluation(chosen=chosen, fold_heads=fold_heads, report=report)
