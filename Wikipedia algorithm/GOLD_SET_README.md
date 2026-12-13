# Gold Set — README

Holds the hand-labelled ground-truth files that calibrate and test the vector stores and the section classifier, so thresholds are fitted to human labels rather than guessed.

Labels here are frozen. Once recorded, a calibrated store's disagreement with a label means the store is revised, never the label.

## 1. The four files

| File | Rows | What it holds |
| :-- | :-- | :-- |
| `gold-set-section-classifier.csv` | 36 rows, 36 articles | Per-paragraph data, interpretation or neither labels, with an article-level tier, for the section classifier |
| `gold-set-vector-families.csv` | 192 rows, 12–29 per family | Per-article signal-fires judgement, with a tier where one applies, for the 10 vector families |
| `gold-set-negative-controls.csv` | 34 rows, 1–8 per family | Cases where the old keyword detector would misfire and the semantic judgement disagrees |
| `gold-set-three-tier.csv` | 136 rows over 45 titles | Paragraph text with a human tier: `1` = data, `3` = interpretation. Read by `scripts/paragraph_eval.py` and `scripts/llm_label_validate.py` |

Full schemas, enums and detection rules per family: `GOLD_SET_LABELLING_PROCEDURE.md`.
Category-flag reference (six boolean flags that gate or modify signals): `CATEGORY_FLAGS_VALIDATION.md`.

## 2. Validation

**Run from:** the repo root.

```bash
node --test "Wikipedia algorithm/tests/validate-gold-set.test.js"
```

Checks structural integrity only: valid enums, no duplicate rows, title membership against `database/scoring-export.json` and `candidate-pool.tsv`, non-empty notes and reason fields, and old-versus-new detector disagreement in every negative control. It does not judge whether an individual label is semantically correct. Exit code 0 means the files are well-formed, not that every label is right.

## 3. Size against the targets

| Set | Target | Current |
| :-- | :-- | :-- |
| Section classifier | 40 articles, a stated minimum that cannot be scaled down | 36 articles, below the minimum |
| Vector families | 20–30 positive rows per family | 192 rows, 12–29 per family |
| Negative controls | At least 5 per family | 34 rows, 1–8 per family; 7 of 10 families have fewer than 5 |

Extend a file by appending rows that follow `GOLD_SET_LABELLING_PROCEDURE.md`, then run the validator.

## 4. Provenance

Article selection came from `database/scoring-export.json` and `candidate-pool.tsv`. Labels were made by reading each article's text. The labelling method is in `GOLD_SET_LABELLING_PROCEDURE.md`.
