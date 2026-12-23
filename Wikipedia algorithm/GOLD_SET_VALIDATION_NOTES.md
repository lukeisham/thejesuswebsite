# Gold-Set Validation Notes

Keeps the gold set trustworthy, by recording what keeps it in step with the ranked list and what
limits the conclusions it can support.

## 1. Membership

| File | Holds |
| :-- | :-- |
| `gold-set-section-classifier.csv` | Ranked articles only |
| `gold-set-vector-families.csv` | Ranked articles only |
| `gold-set-negative-controls.csv` | Articles outside the ranked list |

When an article leaves the ranked list, remove its rows from the first two files. When a
negative-control article joins the ranked list, move its row to the vector-families file.

## 2. Statistical power

Tier accuracy has no pass mark (D-175), and the gold set is too small to measure it precisely.
With 33 to 39 scorable articles, the confidence radius is ±0.12 at 95% confidence. A radius below
±0.08 needs more than about 60 articles. The section-classifier file has 36 rows, about 33 of them
scorable. Each labelled row that you remove widens the radius.

## 3. Validator

`tests/validate-gold-set.test.js` catches gold-set drift. `GOLD_SET_README.md` section 2 gives the
command and the checks.
