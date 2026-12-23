"""Threshold constants and configuration for the section classifier.

All thresholds are developer-machine calibration artefacts. They are not
stored in the database — the VPS never runs scoring, so it has no use
for them.
"""

from pathlib import Path

# ---------------------------------------------------------------------------
# Paths — relative to this file's directory (the classifier package root).
# ---------------------------------------------------------------------------
CLASSIFIER_DIR = Path(__file__).resolve().parent
MODEL_DIR = CLASSIFIER_DIR / "model"
VECTOR_STORES_DIR = CLASSIFIER_DIR.parent / "vector-stores"
EXEMPLARS_DIR = CLASSIFIER_DIR.parent / "exemplars"

# Model files
MODEL_ONNX_PATH = MODEL_DIR / "model.onnx"
VOCAB_PATH = MODEL_DIR / "vocab.txt"

# FAISS store names (one index + one sidecar JSON per store).
# Four stores: data (Tier 1), close-analysis (Tier 2), interpretation (Tier 3),
# and register (class-independent prose-quality gate).
# The Tier-2 (close-analysis) store is mandatory.
STORE_NAMES = ("data-bucket", "close-analysis", "interpretation-bucket", "register")

# ---------------------------------------------------------------------------
# Embedding / retrieval
# ---------------------------------------------------------------------------

# Maximum sequence length for the MiniLM tokenizer (BERT-base is 512).
# MiniLM-L6-v2 uses 256 by default but can handle up to 512.
MAX_SEQ_LENGTH = 256

# Number of nearest exemplars to retrieve per query span per store.
TOP_K = 5

# Nearest-neighbour-label rule threshold:
# A negative exemplar only kills the score when its cosine similarity
# to the query exceeds this threshold. Weaker negative matches are
# ignored — they're too distant for the negative signal to be meaningful.
# Calibrated empirically; lower values = stricter, higher = more permissive.
NN_NEGATIVE_THRESHOLD: float = 0.75

# ---------------------------------------------------------------------------
# Paragraph classification thresholds
# ---------------------------------------------------------------------------

# t_data — threshold for the data-bucket similarity score. A paragraph whose
# data-bucket mean cosine exceeds this value is considered to have a data
# signal. Calibrated on the gold set. Can be set independently from
# t_interp and t_close; the calibration sweep explores asymmetric thresholds.
t_data: float = 0.60

# t_close — threshold for the close-analysis (Tier 2) similarity score.
# A paragraph whose close-analysis mean cosine exceeds this value is
# considered to have a close-analysis signal.
t_close: float = 0.60

# t_interp — threshold for the interpretation-bucket similarity score.
# Independent from t_data so that a higher bar can be set for interpretation
# labelling (which the model finds easier) than for data labelling (which
# the model finds harder — see VALIDATION_REPORT.md failure modes).
t_interp: float = 0.45

# t_register — threshold for the register-store score. Applied as a single
# class-independent prose-quality gate: a paragraph must clear this bar to
# be considered class-bearing at all. If the register score is below this
# threshold, the paragraph is labelled 'neither' regardless of its data or
# interpretation scores. Two class thresholds would make the register check
# identical for both classes, so the gate takes one threshold alone.
#
# Set by an independent sweep in calibrate.py (np.arange(0.15, 0.45, 0.05)). The
# sweep must not reuse the t_data grid: that passes t_data into this slot, so
# t_register would track t_data by accident. A value of 0.40 rejects about
# half of real body paragraphs as 'neither' (CLASSIFIER_DIAGNOSIS.md §B).
# The winner sits at the grid floor, so a lower value may do better; untested.
t_register: float = 0.15

# The thresholds above and t_sep hold only for the rule that produced the scores
# they were calibrated on: each rule puts scores on a different scale.
# calibrate.py's update_config() writes this value together with them.
SCORING_RULE: str = "centroid"

# ---------------------------------------------------------------------------
# Separation ratio & tier assignment
# ---------------------------------------------------------------------------

# Clean-split threshold: an article whose separation ratio >= t_sep
# is treated as having a clear data/interpretation split.
# Comes from the centroid calibration sweep (CLASSIFIER_EXPERIMENTS.md §D.4).
t_sep: float = 0.50

# Minimum number of labelled paragraphs (data or interpretation, not other)
# required before tier assignment proceeds. Fewer than N_min → tier 0.
N_min: int = 3

# Separation-mode flag — selects which separation functional to use.
#   "adjacency"  → compute_separation_ratio() (adjacency-based)
#   "block"      → compute_separation_blocks() (block-structure)
# The four-way bake-off crosses this flag with the scoring-rule choice.
SEPARATION_MODE: str = "adjacency"

# Row-3 tier contributions (row 3 of the tier table in the algorithm guide).
# Source of truth — rank_engine.py and api/scripts/import-wikipedia-scoring.js
# must import from here or mirror these values exactly.
#
#  +10   both classes present AND separation >= t_sep  (clear split)
#   -5   both classes present BUT separation < t_sep   (muddled — the worst
#          outcome: an article that mixes description and interpretation
#          without a clean separation is judged worse than one that simply
#          never attempts the split)
#    0   only one class present                        (one-sided — no split
#          to judge; short single-tier parable/place articles are
#          legitimately one-sided and are not penalised for it)
#    0   unclassifiable (fewer than N_min paragraphs)
#
# The classifier's own tier accuracy has not passed its gate, so these weights
# rest on judgement, not on a measured result. CLASSIFIER_DIAGNOSIS.md records
# the open question of whether classifier tiers or the LLM labels should drive them.
#
# Note: one-sided and unclassifiable both map to 0, but their distinct
# tier_state strings are preserved in score_article() output for debugging.
TIER_CLEAR: int = 10
TIER_MUDDLED: int = -5
TIER_ONE_SIDED: int = 0
TIER_UNCLASSIFIABLE: int = 0

# ---------------------------------------------------------------------------
# Paragraph labels (controlled vocabulary)
# ---------------------------------------------------------------------------
LABEL_DATA: str = "data"
LABEL_CLOSE_ANALYSIS: str = "close"
LABEL_INTERPRETATION: str = "interpretation"
LABEL_OTHER: str = "other"
LABEL_NEITHER: str = "neither"

# Positional labels — assigned by position, never by the classifier.
# The lede and reference/bibliography list are always "other".
POSITIONAL_OTHER_PATTERNS: tuple[str, ...] = (
    "references",
    "notes",
    "footnotes",
    "bibliography",
    "further reading",
    "external links",
    "see also",
)

# ---------------------------------------------------------------------------
# Trained paragraph head
# ---------------------------------------------------------------------------
# Weights of the linear head that classify_paragraphs(scoring_rule="head")
# loads. scripts/train_paragraph_head.py writes this file. The head is parked
# and not in use: the Jev labels are the source for row 3. It matters again only
# if Jev stops and new articles need labels. Its pass bars stay provisional.
# The weights hold three classes, so scoring_rule="head" can return a "close"
# label, although the labelling rubric has only data and interpretation.
PARAGRAPH_HEAD_PATH = CLASSIFIER_DIR / "paragraph-head.json"

# ---------------------------------------------------------------------------
# Export
# ---------------------------------------------------------------------------
BUCKET_LABELS_PATH = CLASSIFIER_DIR.parent / "bucket-labels.json"
