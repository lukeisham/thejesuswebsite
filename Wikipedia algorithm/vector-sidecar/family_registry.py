"""Family names, store names and thresholds that app.py classifies against.

The file name must differ from the sibling families/ package: pytest runs both
suites in one process, where a shared name makes app.py import the wrong one.

FAMILY_STORE_MAP and the thresholds copy values from families/config.py and
classifier/config.py, so the sidecar imports nothing outside its own folder.
Change both sides together. api/routes/wikipedia.js lists the same family names
and refuses any other.

The thresholds are constants here, not read from vector-family-thresholds.yaml,
because three numbers do not justify a YAML parser on the server.
"""

# Public family name -> underlying store name. A public name may reuse
# another family's store (confessional-balance reuses balanced-debate).
FAMILY_STORE_MAP: dict[str, str] = {
    "data-bucket": "data-bucket",
    "interpretation-bucket": "interpretation-bucket",
    "register": "register",
    "balanced-debate": "balanced-debate",
    "anti-supernatural": "anti-supernatural",
    "ot-nt-discontinuity": "ot-nt-discontinuity",
    "mythicist-framing": "mythicist-framing",
    "jesus-seminar": "jesus-seminar",
    "secular-materialist": "secular-materialist",
    "confessional-balance": "balanced-debate",
    "literary-analysis": "literary-analysis",
    "gnostic-over-emphasis": "gnostic-over-emphasis",
}

# Stores that live directly under vector-stores/ (classifier's three buckets)
# rather than in their own vector-stores/<name>/ subdirectory (the nine
# signal families). build_stores.py and families/export.py set that layout.
FLAT_STORES: frozenset[str] = frozenset({"data-bucket", "interpretation-bucket", "register"})

# A query span must clear this similarity threshold for a "fire" to register.
T_FIRE: float = 0.55

# A query span clearing this threshold is a "strong" hit.
T_STRONG: float = 0.70

# Nearest-neighbour-label rule: a negative exemplar only suppresses the verdict when its similarity to the
# query exceeds this threshold — a weak negative match is too distant to
# mean anything.
NN_NEGATIVE_THRESHOLD: float = 0.75
