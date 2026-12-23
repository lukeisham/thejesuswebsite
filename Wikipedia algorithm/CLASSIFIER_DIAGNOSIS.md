# Classifier Diagnosis

This record measures how well the paragraph classifier agrees with human and LLM labels. It takes labelled paragraphs and articles, and gives the numbers that decide whether a trained paragraph head may replace the store scoring.

`calibrate.py` writes some sections. For how the pipeline works now, read
`ALGORITHM_GUIDE_the_how.md`.

**Gold set articles:** 36
**Articles with human labels:** 36

> **Note on counts:** "Gold set articles" / "human labels" above is the row count of `gold-set-section-classifier.csv` (36). Elsewhere in this doc, a count like "33" refers to a *different* thing: articles that were successfully fetched from the Wikipedia API during calibration, not a row count — see CLASSIFIER_CALIBRATION.md ("Fetched 33/39 gold-set articles"). Do not conflate the two.

## S — Current state

| Item | Value |
|---|---|
| Label source for row 3 | Jev (`jev-1.13.0`, prompt `jev-ad451`): 270 articles, 7,870 paragraphs, in `labels-corpus.json` |
| Embedding fallback, used for an article with no current label | `centroid` scoring rule, `adjacency` separation |
| Live thresholds (`classifier/config.py`) | `t_data` 0.60, `t_close` 0.60, `t_interp` 0.45, `t_register` 0.15, `t_sep` 0.50, `N_min` 3 |
| Trained paragraph head | Parked and not in use |

The head matters again only if Jev stops and new articles need labels. Its last scores are below. Its pass bars stay provisional (D-046). `classifier/paragraph-head.json` holds the older three-class weights, not this two-class head.

| Measure | Two-class head | Pass bar |
|---|---|---|
| Pooled tier kappa | 0.310 | 0.40 |
| Pooled recall on non-`clear_split` articles | 0.444 | 0.50 |
| Human gold, out of fold: accuracy / kappa | 0.868 / 0.730 | not set |

Past experiments (§D.4 to §D.8.2) are in `CLASSIFIER_EXPERIMENTS.md`.

## A.1 — Separation-metric diagnostic (human labels only)

This diagnostic runs `compute_separation_ratio()` on the **human** gold-set
labels — no model inference is involved. It answers: does the current
adjacency-based metric measure what the human labels encode?

| Metric | Value |
|---|---|
| t_sep threshold | 0.60 |
| Articles with `clear_split` human tier | 23 |
| `clear_split` articles that fail t_sep on own gold labels | 0 |
| Metric/label mismatch rate | 0.0% (0/23) |

**Finding:** All human `clear_split` articles pass the current t_sep=0.60 threshold on their own gold labels. The metric and the labelling construct are consistent — whatever accuracy gap remains is downstream of this metric (embedding or thresholding). See `CLASSIFIER_EXPERIMENTS.md` §D.4 for the currently measured tier accuracy.

### Per-article details

> **Stale-table caveat:** the table below lists three articles ("List of gospels", "Four Evangelists", "Synoptic Gospels") that are not in the current gold set. They stay in place because removing rows without recomputing the metrics derived from them would silently change the accuracy/coverage figures elsewhere in this document; a full refresh requires re-running `calibrate.py`.

| Article | Human tier | Separation | Transitions | Data | Interp | Total | Metric failure? |
|---|---|---|---|---|---|---|---|
| Women at the crucifixion | muddled | 0.2500 | 3 | 3 | 2 | 5 | ✓ |
| Date of the birth of Jesus | muddled | 0.4615 | 21 | 26 | 14 | 40 | ✓ |
| Synoptic Gospels | muddled | 0.5357 | 13 | 20 | 9 | 33 | ✓ |
| Crucifixion of Jesus | muddled | 0.5455 | 20 | 29 | 16 | 46 | ✓ |
| Jesus predicts his death | muddled | 0.5455 | 10 | 16 | 7 | 24 | ✓ |
| Last Supper | muddled | 0.5745 | 20 | 28 | 20 | 49 | ✓ |
| Triumphal entry into Jerusalem | muddled | 0.6071 | 22 | 26 | 31 | 57 | ✓ |
| Kiss of Judas | muddled | 0.6250 | 3 | 6 | 3 | 11 | ✓ |
| Jesus and the woman taken in adultery | muddled | 0.6579 | 13 | 28 | 11 | 39 | ✓ |
| Pilate's court | muddled | 0.6667 | 3 | 7 | 3 | 10 | ✓ |
| Sanhedrin trial of Jesus | muddled | 0.6667 | 5 | 13 | 3 | 16 | ✓ |
| Jesus' authority questioned | muddled | 0.6667 | 2 | 6 | 1 | 7 | ✓ |
| Calvary | muddled | 0.6719 | 21 | 43 | 22 | 65 | ✓ |
| Naked fugitive | clear_split | 0.7143 | 2 | 4 | 4 | 8 | ✓ |
| Gospel of John | clear_split | 0.7209 | 12 | 14 | 30 | 46 | ✓ |
| Nativity of Jesus | clear_split | 0.7234 | 13 | 20 | 28 | 48 | ✓ |
| Crucifixion darkness | clear_split | 0.7241 | 8 | 12 | 18 | 30 | ✓ |
| Gospel harmony | clear_split | 0.7500 | 6 | 18 | 7 | 27 | ✓ |
| Arrest of Jesus | clear_split | 0.7500 | 2 | 8 | 1 | 9 | ✓ |
| Transfiguration of Jesus | clear_split | 0.7500 | 8 | 15 | 18 | 33 | ✓ |
| Four Evangelists | clear_split | 0.7619 | 5 | 14 | 8 | 23 | ✓ |
| Gospel of Mark | clear_split | 0.7674 | 10 | 21 | 23 | 46 | ✓ |
| List of gospels | clear_split | 0.7727 | 10 | 40 | 5 | 50 | ✓ |
| Passion of Jesus | clear_split | 0.7733 | 17 | 60 | 16 | 77 | ✓ |
| Raising of Jairus' daughter | clear_split | 0.7857 | 3 | 7 | 8 | 15 | ✓ |
| Thirty pieces of silver | clear_split | 0.7895 | 4 | 16 | 4 | 20 | ✓ |
| Galilee | clear_split | 0.7895 | 4 | 17 | 3 | 20 | ✓ |
| Gospel of Luke | clear_split | 0.8000 | 5 | 8 | 18 | 29 | ✓ |
| Bargain of Judas | clear_split | 0.8000 | 1 | 5 | 1 | 6 | ✓ |
| Cleansing of the Temple | clear_split | 0.8125 | 6 | 9 | 24 | 35 | ✓ |
| Rich man and Lazarus | clear_split | 0.8372 | 7 | 27 | 17 | 44 | ✓ |
| Anointing of Jesus | clear_split | 0.8421 | 3 | 10 | 10 | 20 | ✓ |
| Emmaus | clear_split | 0.8462 | 8 | 43 | 10 | 53 | ✓ |
| Resurrection of Jesus | clear_split | 0.8605 | 6 | 8 | 36 | 45 | ✓ |
| Gospel of Matthew | clear_split | 0.8667 | 4 | 13 | 18 | 31 | ✓ |
| Matthew the Apostle | clear_split | 0.8667 | 2 | 15 | 1 | 16 | ✓ |
| Historicity of the Gospels | clear_split | 0.8704 | 7 | 9 | 46 | 55 | ✓ |
| Jesus at Herod's court | clear_split | 0.8750 | 1 | 6 | 3 | 9 | ✓ |
| Oral gospel traditions | one_side_only | 1.0000 | 0 | 0 | 22 | 22 | ✓ |

## A.3 — Register-store gate audit

**Current implementation (`classifier/labeler.py`, `_label_paragraph()`):** the register score is applied as a single **class-independent** gate, checked before the per-class comparisons even run:

```python
if register_score < t_register_threshold:
    return LABEL_NEITHER

is_data = data_score >= t_data_threshold
is_close = close_score >= t_close_threshold
is_interp = interp_score >= t_interp_threshold
```

A paragraph must clear `t_register` to be considered class-bearing at all; if it does, the data/close/interpretation labels are then decided independently by their own thresholds. This is class-independent by design — it is a prose-quality gate, not a per-class confirmation.

**Why one gate:** keep the register check as one class-independent gate. Per-class checks of `register_score` against `t_data` and `t_interp` look like per-class confirmation, but with `t_data == t_interp` they are the same test and add nothing.

**Finding: the gate's failures split between the negative-exemplar rule and low scores.** `scripts/diagnose_register_gate.py` (§B) measured the register gate's actual failures directly against the gold-set paragraph labels. Of 28 failures, **13 (46.4%)** came from the nearest-neighbour-negative rule and **15 (53.6%)** were plain mean-cosine below `t_register`. The register store has only 32 exemplars (20 positive / 12 negative) versus 80+ for each of the other three stores. See §B for the full paragraph-level before/after measurement.

## A.4 — Calibration sweep coverage gaps

`calibrate.py`'s `sweep_t_data_interp_from_cache()` sweeps `t_data`, `t_close`, `t_interp`, and `t_register` as four **independent** grids (nested loops, each over its own `np.arange(...)`), not a tied pair — asymmetric thresholds (e.g. `t_data=0.60, t_interp=0.45`) are explored and are in fact what the current winning configuration uses. Check the current function body before trusting this claim on a later rerun, since the sweep implementation can change independently of this doc.

`calibrate.py`'s `choose_best()` maximises accuracy over all 36 gold-set articles with **no held-out set** — the reported tier accuracy (see `CLASSIFIER_EXPERIMENTS.md` §D.4) is an in-sample optimum, and the true out-of-sample accuracy could be lower. See `CLASSIFIER_EXPERIMENTS.md` §D.5 for the honest out-of-sample estimate against the LLM-labelled corpus.

## A.5 — Bootstrap confidence interval

At n=36 gold-set articles, a Wilson-score 95% CI band for a proportion near 0.5 is roughly ±0.15 — the sample is small enough that tier accuracy alone is a noisy signal. `CLASSIFIER_EXPERIMENTS.md` §D.4 reports the actual bootstrap 95% CI for the current calibrated configuration (computed directly by `calibrate.py`'s `bootstrap_ci()`, which is more precise than this generic approximation); read the accuracy number there alongside its CI rather than as a point estimate.

**Implication for reading tier accuracy:** any tier accuracy from a calibration run should be read against its own CI at this sample size (n=36). Gold-set expansion should be scoped as a prerequisite for any activation decision.

## C — Paragraph-level evaluation harness

Generated automatically by `calibrate.py` on every run, at the winning bake-off configuration (`scoring_rule=centroid`, `t_data=0.60`, `t_close=0.60`, `t_interp=0.45`, `t_register=0.15`). See `scripts/paragraph_eval.py` for the shared implementation used here and by `scripts/diagnose_register_gate.py` (§B).

### C.1 — Corpus-wide raw label distribution and `neither` rate

Covers all 1301 classified paragraphs across the gold-set articles (no gold alignment required for this slice).

| Label | Count |
|---|---|
| data | 272 |
| close | 165 |
| interpretation | 661 |
| neither | 167 |
| other | 36 |

`neither` rate: **12.8%** (167/1301) vs. human baseline **2.3%** (28/1,219).

### C.2 — Aligned-6 confusion matrix (index-aligned gold paragraphs)

Covers 91 of the 1,219 gold-set-section-classifier.csv paragraph labels (91/1219 = 7.5%) — the only paragraphs where the classifier's own segmentation exactly matches gold's paragraph count (6/36 articles: Gospel of Luke, Gospel of Matthew, Women at the crucifixion, Naked fugitive, Jesus at Herod's court, Arrest of Jesus). The remaining gold labels cannot be index-aligned; see §C.4 for why.

Collapsed confusion matrix (gold rows x predicted columns; 'close' predictions collapsed into 'data', 'other' into 'neither'):

| Gold \ Pred | data | interpretation | neither |
|---|---|---|---|
| data | 24 | 10 | 8 |
| interpretation | 16 | 27 | 3 |
| neither | 0 | 3 | 0 |

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| data | 0.600 | 0.571 | 0.585 | 42 |
| interpretation | 0.675 | 0.587 | 0.628 | 46 |
| neither | 0.000 | 0.000 | 0.000 | 3 |

**Data-vs-interpretation accuracy (restricted to classified paragraphs):** 0.662 (51/77).

### C.3 — Three-tier standalone confusion matrix

Covers all 136 paragraphs in `gold-set-three-tier.csv` (45 articles), classified standalone with no surrounding article context (no alignment needed — the gold file carries the actual paragraph text). This is the only measurement in the codebase that validates the close-analysis (Tier 2) store directly against a human label, since gold-set-section-classifier.csv only distinguishes data/interpretation/neither. Coverage caveat: only 9 of gold-set-three-tier.csv's 45 article titles overlap with the 36-article gold-set-section-classifier.csv, and 130/136 rows are paragraph_index 0-2 (ledes/openings) — this is a different, opening-skewed sample, not a text-bearing subset of the 1,219-label corpus.

Raw (pre-collapse) predicted-label distribution on this slice:

| Label | Count |
|---|---|
| data | 55 |
| close | 20 |
| interpretation | 50 |
| neither | 11 |
| other | 0 |

Collapsed confusion matrix (gold rows x predicted columns):

| Gold \ Pred | data | interpretation | neither |
|---|---|---|---|
| data | 64 | 26 | 7 |
| interpretation | 11 | 24 | 4 |
| neither | 0 | 0 | 0 |

| Class | Precision | Recall | F1 | Support |
|---|---|---|---|---|
| data | 0.853 | 0.660 | 0.744 | 97 |
| interpretation | 0.480 | 0.615 | 0.539 | 39 |
| neither | 0.000 | 0.000 | 0.000 | 0 |

**Data-vs-interpretation accuracy (restricted to classified paragraphs):** 0.704 (88/125).

`neither` rate on this slice: **8.1%** (11/136).

### C.4 — Why the full 1,219-label corpus can't be measured directly

`gold-set-section-classifier.csv`'s `per_paragraph_labels` column carries labels only, no paragraph text — so there is nothing to text-match against for the articles whose classifier-side paragraph count doesn't match gold's (see CLASSIFIER_DIAGNOSIS.md §A.1, VALIDATION_REPORT.md). Re-deriving the original labellers' paragraph segmentation is not reproducible after the fact: `GOLD_SET_LABELLING_PROCEDURE.md` describes labelling against the *visually rendered* Wikipedia page, while the classifier (and this harness) reads the parse-API HTML extract — the two pipelines split paragraphs at different points (e.g. infobox/caption text, collapsed sections) with no recorded mapping between them. `gold-set-three-tier.csv` (§C.3) was checked as a text-matching bridge — it carries `paragraph_text` — but for the 9 article titles it shares with the 36-article gold set, none of its 31 paragraph texts appear verbatim, as a substring, or as a close fuzzy match (difflib, cutoff=0.6) in the corresponding live-fetched paragraphs; Wikipedia article text has drifted since the gold set was labelled and/or the recorded text was paraphrased rather than extracted verbatim. Expanding coverage further requires new data — either re-labelling against the classifier's own parse-API segmentation, or a scripted, versioned re-extraction with a recorded index mapping — not something this harness can produce honestly from the files that exist today. §C.1-C.3 therefore report their own coverage explicitly rather than presenting the aligned/standalone slices as corpus-wide.
## B — Register-gate coverage diagnostic

Measures the register gate's paragraph-level cost directly against the 1,219 gold-set paragraph labels (`gold-set-section-classifier.csv`, `per_paragraph_labels`), rather than inferring it from article-level tier accuracy. See `scripts/diagnose_register_gate.py`.

### B.1 — Root cause: threshold coverage, not mislabelled exemplars

At the pre-fix config (`t_register=0.40`), of 1320 body paragraphs across all 36 gold articles, the register gate failed on 28 (2.1%):

- **13** (1.0%) were zeroed by the nearest-neighbour-negative rule (nearest register-store match is a 'negative' exemplar at cosine ≥ 0.75) — this rules out mislabelled/overly-broad negative exemplars as the dominant cause.

- **15** (1.1%) fell below t_register on plain mean-cosine with no strong negative match — this is the dominant failure mode. The register store has only 32 exemplars total (20 positive / 12 negative), the smallest of the four stores (vs 80+ each for data/close/interpretation), so real paragraphs routinely score below a 0.40 bar against a small positive set.

### B.2 — Root cause: t_register was not independently calibrated

`calibrate.py`'s `sweep_t_data_interp_from_cache()` silently passed the `t_data` grid value into `evaluate_tiers_from_cache()`'s `t_reg` parameter, so `t_register` was not swept on its own axis. The reported `t_register=0.40` of those runs is an artefact of `t_data`'s value, not a calibrated result. The sweep now gives `t_register` its own grid (`np.arange(0.15, 0.45, 0.05)`, independent of the t_data/t_close/t_interp grid).

### B.3 — Before / after the fix

| Metric | Pre-fix (mean-cosine, t_register=0.40) | Post-fix (centroid, t_register=0.15) |
|---|---|---|
| Corpus-wide `neither` rate (36 articles) | 49.7% | 12.6% |
| Gold `neither` rate (human labellers) | 2.3% (28/1,219) | 2.3% (28/1,219) |
| False `neither` on real data/interp paragraphs (aligned-6 slice) | 28/88 (31.8%) | 11/88 (12.5%) |
| Data-vs-interpretation accuracy on classified paragraphs (aligned-6) | 0.700 (n=60) | 0.662 (n=77) |

**Finding:** the register-gate fix cuts the corpus-wide `neither` rate by roughly 37% of the corpus and lets far more real data/interpretation paragraphs reach classification at all. Data-vs-interpretation accuracy measured on the larger, less cherry-picked post-fix sample (n=77) is 0.662 — the pre-fix accuracy of 0.700 was measured on a smaller sample (n=60) because the over-firing gate had already filtered out the harder paragraphs, inflating the apparent accuracy through survivorship bias. Neither number supports 'the embedding model cannot separate the axis' — both are well above the 50% chance rate for a binary split.

**Open question:** the fixed sweep's grid floor for t_register was 0.15, and the winning configuration landed exactly on that floor — the same floor-pinning pattern seen earlier for t_data/t_interp. Whether an even lower t_register would help further, or whether 0.15 already over-admits low-quality paragraphs, is untested here — flagged as a follow-up for the next calibration pass.
