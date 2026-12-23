# 🧠 Wikipedia Algorithm — Implementation Guide

Ranks Wikipedia articles about Jesus by how well they substantiate their content, so readers can see why an article earned its place. This guide is the reference for maintainers of the scoring pipeline.

---

## 🔄 1. Article Lifecycle

Stages 1–3 (pool creation, selection, and the weights table) are defined in
`ALGORITHM_GUIDE_the_what.md`. This guide covers Stages 4–6, the technical
pipeline.

```
STAGE 1 — CANDIDATE POOL   ⎤
STAGE 2 — SELECTION        ⎦ See ALGORITHM_GUIDE_the_what.md
STAGE 3 — RANK (weights table)

STAGE 3.5 — HARVEST
    Headless Chrome opens each article in Wikipedia
    injects extract.js → raw signals (DOM + regex)
    → per-article signal dict (verse counts, keyword hits, category flags)

STAGE 4 — CLASSIFY (OFFLINE, DEV MACHINE ONLY)
    classifier/ pipeline (MiniLM ONNX + FAISS)
    → bucket-labels.json (per-paragraph data/interpretation labels)
      data_interp_split (row 3) scores from the LLM-labelled corpus
      (labels-corpus.json, made from the Jev labels). The embedding classifier
      is a cross-check. Tier accuracy is reported with no pass mark.
    families/ pipeline (9 vector-embedding stores)
    → vector-family-scores.json (per-family contributions)
      A family whose precision is under the 0.80 floor uses its keyword
      fallback (vector-family-thresholds.yaml).

    While a family has no vector score, the system uses its dormant keyword
    fallback. One signal, balanced_debate, is pending because it has no
    per-paragraph fallback (§2.5).

STAGE 5 — SCORE
    rank_engine.py merges upstream artifacts + keyword fallbacks
    → computes net_score = Σ 25 signal contributions
    → sorts by net_score (ties broken alphabetically), numbers 1–255
    → writes database/scoring-export.json
    → writes Wikipedia Articles.csv, Scoring Detail.csv, wiki-bulk-paste.txt

STAGE 6 — DEPLOY
    git push database/scoring-export.json → GitHub
    deploy.sh runs import-wikipedia-scoring.js
    → validates all 255 × 25 signals in a single transaction
    → writes wikipedia_articles + wikipedia_article_signals to SQLite
    → frontend/debate/wikipedia.html renders the 5×5 grid widget
```

**⚠️ Key constraint:** Stages 1–5 run entirely on a dev machine. Stage 6 is the only step that touches the VPS. The VPS has no Python, no ML model, and no scoring runtime — it only imports a pre-computed JSON file.

---

## 🏗️ 2. Architectural Decisions

### 💻☁️ 2.1 Offline/online split

```
DEV MACHINE (Python, ~265 MB ML deps)          VPS (Node, no Python scoring)
─────────────────────────────────────────       ─────────────────────────────
extract.js ──► raw signals
    │
    ▼
classifier/ + families/ ──► bucket-labels.json  ✗ NOT ON VPS
                        ──► vector-family-scores.json  ✗ NOT ON VPS
    │
    ▼
rank_engine.py ──► database/scoring-export.json ──git──► deploy.sh
                                                         │
                                                         ▼
                                         import-wikipedia-scoring.js
                                                         │
                                                         ▼
                                             GET /api/wikipedia
                                                         │
                                                         ▼
                                        frontend/debate/wikipedia.html
                                              (5×5 grid widget)

                                         vector-sidecar/ (FastAPI :8901)
                                         ── POST /wikipedia/signal-check
                                            live editorial spot-checks only
                                            NOT part of the scoring path
```

**💡 Why:** this document's design constraint caps ML dependencies and forbids
shipping a scoring runtime to the VPS. The VPS has no Python, no model, no FAISS in the
scoring path. Scoring is a developer action whose only output is a committed
JSON file.

**⚠️ Consequence:** nothing on the VPS can detect that a score is wrong, stale, or
that the classifier that produced it was never run. The import script's
validation is the only guard.

**🖥️ Vector-sidecar serving endpoint:** the VPS *does* host the vector stores for
live query serving (separate from scoring). `Wikipedia algorithm/vector-sidecar/`
runs as a FastAPI process on port 8901, loopback-only. `POST /wikipedia/signal-check`
takes free text + a family name and returns the nearest exemplar(s) plus a
fire/no-fire verdict using the same nearest-neighbour-label rule as offline
scoring. This is for live editorial spot-checks only — it is NOT part of the
scoring path. Stores reach the VPS by rsync, never by git. Stores live
outside the git working tree so deploys don't destroy them.

### 🔀 2.2 Vector/keyword hybrid — the `vec()` fallback pattern

Every vector-covered signal uses this pattern (rank_engine.py L205–211):

```python
def vec(sig, signal_key, fallback):
    v = sig.get(f"__vector_{signal_key}")
    return v if v is not None else fallback
```

- `__vector_<key>` values are pre-computed by the family scorer and merged by
  `merge_upstream_signals()`.
- If the vector family has no score or its precision floor was not met, `vec()`
  returns the dormant keyword-detector fallback.
- Nine vector families map to signals via `VECTOR_FAMILY_TO_SIGNAL` (L55–65).

**🔵 Fallback:** a family whose store has not cleared the 0.80 floor is scored by
its keyword fallback.

### 🔒 2.3 All-or-nothing import

import-wikipedia-scoring.js validates every article before any DB write:

- Every contribution key must be in `KNOWN_SIGNAL_KEYS` (25 keys).
- `|contribution| ≤ |derived cap|` with matching sign.
- `Σcontributions = net_score` for all 255 articles.
- All-zero integrity check: every non-pending signal must have ≥1 non-zero
  value across the corpus, or the import aborts.
- Writes happen in a single SQLite transaction — partial import never reaches
  the live site.

### 🏷️ 2.4 Category flags — single source of truth

Six boolean flags computed once by extract.js from the Wikipedia category
strip (`#mw-normal-catlinks`). Detection rules for how each flag is determined
live in `ALGORITHM_GUIDE_the_what.md` §"Category flags".
Every downstream signal reads these same six booleans. A single flag error
propagates to all gated signals silently.

| Flag | % of corpus | Gates |
|---|---|---|
| `is_passion` | 10.6% | Religious art sensitivity, gnostic/mythicist/supernatural/secular-materialist raised sensitivity |
| `is_miracle` | 11.4% | Supernatural/secular-materialist scope |
| `is_parable` | 16.1% | Commentary signal, ancient-historian cap (lowered to +3), manuscript cap (not doubled), literary analysis tier |
| `is_location` | 18.4% | Archaeology bonus: +2 → +8 |
| `is_teaching` | 16.1% | Commentary signal, manuscript cap (doubled), literary analysis tier |
| `is_bible_book` | 4.3% | Manuscript cap (doubled), literary analysis tier |

**📊 27.1% of articles carry no flag.**

### ⏳ 2.5 Pending signals — one of 25 scores 0

All 25 signals are full members of the rubric; their caps always count toward
`max_possible`. One scores 0 for every article: `balanced_debate` (row 5). Its vector
family is below the precision floor, its keyword fallback is off in `extract.js`, and no
per-paragraph detector exists in Python. It stays in `PENDING_SIGNAL_KEYS` until a
detector exists and a rescore shows varied values.

`confessional_balance` (row 17), `ot_nt_criticism` (row 20), `supernatural_criticism`
(row 22) and `secular_materialist` (row 23) also have families below the floor. They score
from their keyword fallbacks, and their placement depends on the section labels.

`data_interp_split` (row 3, target +10/−5/0/0) is **not** pending. Its primary
source is the LLM-labelled corpus; the embedding classifier is a cross-check.

`literary_analysis` (row 10, +6/+4) is **not** pending. It scores from the
vector family store (80 positive and 60 negative exemplars) at t_fire=0.56.

The pending state is tracked by:
- `PENDING_SIGNAL_KEYS` in `api/scripts/import-wikipedia-scoring.js` (exempts
  pending keys from the all-zero integrity check).
- `data_interp_pending` flag in `rank_engine.py` (keeps a signal's cap at its
  real weight rather than collapsing it to 0 while pending).
- The pending-signal handling in §8.3 below.

Pending cells render in the grid identically to ordinary unfired signals — no
distinct styling or tooltip. The distinction lives only in documentation.

### 📐 2.6 Placement multipliers — structural proxies, not stance detection

Jesus Seminar (row 19) and Mythicist (row 21) apply placement multipliers:

| Placement | Multiplier |
|---|---|
| Cited in data/narrative sections | ×2 |
| Cited only in interpretation sections | ×0.5 |
| Mixed / ambiguous | ×1 |

Applied to the **capped** penalty, then truncated toward zero (`int()`).
An additional **−2 surcharge** applies if balanced debate (row 5) scored 0.

These are structural proxies for stance — the system does not attempt to detect
whether an author is cited approvingly or critically (the stance-blind structural-proxy rationale). Placement and
balanced-debate presence are used as indirect signals.

### 🥇 2.7 Gold set — frozen, single-rater, segmentation-mismatched

- **36 classifier articles** with per-paragraph data/interpretation/neither labels
- **192 vector-family rows** across 10 families
- **34 negative controls** (keyword-detector misfires the vector system must not repeat)
- Labelled by 14 independent agents reading rendered Wikipedia pages
- **Single-rater only** — no inter-rater agreement is measured
- **Segmentation mismatch**: gold set labelled on visually rendered pages;
  classifier reads parse-API HTML (paragraph counts don't align; lede always
  mismatches by construction)
- Labels are frozen once recorded — the gold set is never retrofitted to agree
  with its own output

### 🧩 2.8 Hybrid function shapes — four patterns cover all 25 signals

Every signal follows one of four architectural patterns. Understanding these
shapes is the fastest way to reason about how a signal produces its contribution:

| Shape | Signals | How it works |
|---|---|---|
| **A — Distinct-pattern count** | Balanced debate (row 5), OT–NT continuity (row 20) | The vector store alone produces the count: number of distinct query spans clearing `t_fire`. No list involved. Count times per-hit weight, then cap |
| **B — List counts, placement and balance modify** | Jesus Seminar (row 19), mythicist bias (row 21) | The fixed name list produces the count (reliable citation counter). Two modifiers then apply in order: the placement multiplier (x2 for any hit outside interpretation sections, x0.5 interpretation-only), then an imbalance surcharge of -2 where balanced debate (row 5) scored 0. Stance-blind (see section 2.6) |
| **C — Structural boolean** | Data/interpretation split (row 3), confessional balance (row 17) | Two or more stores must fire together for the signal to resolve true; the weight is flat. For confessional balance, fixed name lists identify who is cited and the store judges whether both sides are represented |
| **D — Tiered presence** | Literary analysis (row 10), Gnostic over-emphasis (row 16), anti-supernatural (row 22), secular-materialist (row 23) | The store fires or does not; if it fires, the tier is chosen by category flags (literary analysis) or by the store's own strength verdict plus placement (Gnostic). Anti-supernatural and secular-materialist use the 7-dimension bias system split into embedding-detected markers and computed metrics |

Placement multipliers (shapes B and D) read the classifier's paragraph labels.
Every contribution remains an integer respecting its cap in the weights table.

### 🎯 2.9 Passion sensitivity trigger

The `is_passion` category flag (10.6% of corpus) gates no signal of its
own. It acts as a **sensitivity trigger**: Passion articles are where
anti-supernatural framing, mythicist citation, and Gnostic over-emphasis are
most likely and most consequential, so the detectors for those signals are tuned
to fire more readily.

**Sensitivity raises detection likelihood; it does not change weights or caps.**
A Passion article and a non-Passion article that both fire a signal score
identically. The trigger only makes firing easier.

Applies to five signals:

| Row | Signal | What raised sensitivity means |
|---|---|---|
| 15 | Religious art | Picture test counts **any** rendered image (including infobox/gallery), not just substantive in-body pictures |
| 16 | Gnostic over-emphasis | `t_fire` and `t_strong` both lowered by the calibrated Passion margin so Gnostic passion/resurrection material reaches the privileged tier on weaker evidence |
| 21 | Mythicist bias | `t_fire` lowered so generic mythicist framing without a named author reaches the count threshold more readily. Placement multiplier and imbalance surcharge are unaffected |
| 22 | Supernatural-worldview criticism | `t_fire` and `t_asym` lowered so a computed dimension fires on a smaller asymmetry ratio |
| 23 | Secular-materialist presuppositions | `t_fire` lowered; scope already extended to Passion articles |

The Passion margin is **one calibrated number**, not five. It is fitted on the
Passion subset of the gold set under the same 0.80 precision floor that governs
the base thresholds. If lowering thresholds on Passion articles cannot hold that
floor, the margin is zero and these signals score Passion articles exactly like
any other.

---

## ⚖️ 3. Weights Table — Source of Truth & Key Files

**Canonical weight spec:** `ALGORITHM_GUIDE_the_what.md` the weights table ("Stage 3 — Ranking
criteria") holds the full 25-row weights table with weight/cap values — that
table is authoritative and is not duplicated here. This section documents
only the implementation details: detection methods and key files per signal.

Rows ordered by weight magnitude: strongest positive first, strongest negative
last. This order is **load-bearing** — the frontend 5×5 grid renders cells in
the weights table order (top-left = earn points, bottom-right = lose points). Do not re-sort.

| # | Signal | Detection | Key files |
|---|--------|-----------|-----------|
| 1 | **Named manuscripts** | Plain list lookup — 12-name fixed list (Codex Sinaiticus → Papyrus 75); generic "papyrus/codex/manuscript" mention = 1 | `rank_engine.py` L228–229, `extract.js` L41–48 |
| 2 | **Bible verses cited** | Regex match on Book Ch:V patterns; deduplicated via Set | `rank_engine.py` L220, `extract.js` L21–25 |
| 3 | **Data/interpretation split** | LLM-labelled corpus (`labels-corpus.json`) gives each body paragraph its label; the vector classifier (4 FAISS stores: data-bucket, close-analysis, interpretation-bucket, register) is a cross-check. Separation ratio → tier | `rank_engine.py` L224–225, `classifier/scorer.py`, `classifier/labeler.py`, `classifier/stores.py`, `classifier/config.py` |
| 4 | **Commentary citations** | Plain list lookup — fixed series names (Anchor Bible, Hermeneia, NICNT, etc.) or "commentary" keyword | `rank_engine.py` L254–255, `extract.js` L33–35 |
| 5 | **Balanced debate** | Vector (the balanced-debate vector store) — store encoding longevity language, named representatives, disagreement across data AND interpretation layers | `rank_engine.py` L247–251, `families/balanced_debate.py`, `exemplars/balanced-debate-positive.jsonl` |
| 6 | **Ante-Nicene authors** | Plain list lookup — 11-name fixed list (Ignatius → Cyprian) | `rank_engine.py` L278, `extract.js` (anteNiceneCount) |
| 7 | **Archaeological site/artefact** | Associated term lookup — IAA/archaeolog-/excavat-/ossuary/inscription keywords | `rank_engine.py` L233–234, `extract.js` L37–39 |
| 8 | **Jewish context** | Plain list lookup — 21-term keyword list (Second Temple, Pharisees, Qumran, Passover, Mishnah, etc.) | `rank_engine.py` L243, `extract.js` (jewishContextHits) |
| 9 | **Non-Christian ancient historians** | Plain list lookup — 8-name fixed list (Josephus → Phlegon) | `rank_engine.py` L258–259, `extract.js` (ancientHistorianCount) |
| 10 | **Literary analysis** | Vector (the literary-analysis vector store) — store trained on narrative criticism, rhetorical devices, genre conventions, intertextual allusion | `rank_engine.py` L262, `families/literary_analysis.py` |
| 11 | **Primary-source quotes** | Blockquote count + long (40+ char) quoted spans | `rank_engine.py` L240, `extract.js` (primarySourceQuoteCount) |
| 12 | **Journal/book citations** | Reference-list inspection — journal-ish (DOI, JSTOR, volume/issue) vs book-ish (ISBN, University Press) markers | `rank_engine.py` L237, `extract.js` L31–32 |
| 13 | **Maps and diagrams** | DOM inspection — mapframe templates, location-map elements, SVG diagrams, captions with "map"/"diagram"/"plan"/"floor plan" | `rank_engine.py` L265, `extract.js` (mapsAndDiagramsCount) |
| 14 | **Wikipedia Good/Featured Article** | DOM inspection for GA/FA indicators (`#mw-indicator-*`) | `rank_engine.py` L268, `extract.js` (wikiQualityHit) |
| 15 | **Religious art** | Context-conditional — evaluates image presence, diagram/map presence, and category together. Passion sensitivity uses wide-picture test | `rank_engine.py` L272–275, `extract.js` (hasPictureWide, hasPictureNarrow, hasDiagramOrMap) |
| 16 | **Gnostic over-emphasis** (dormant keyword fallback only reads the −2 tier) | Vector (the Gnostic-over-emphasis vector store) — trained on Gnostic-as-privileged-source passages. Scans all buckets (data, interpretation, footnotes). Placement feeds tier | `rank_engine.py` L283–284, `families/gnostic_over_emphasis.py` |
| 17 | **Confessional balance** | Vector (the confessional-balance vector store) — reuses balanced-debate store. Fires when critical scholars present but no Evangelical counterpart in interpretation sections | `rank_engine.py` L288–297, `families/confessional_balance.py` |
| 18 | **Other-religion sources** | Plain list lookup — Islamic, Mormon, Buddhist, Hindu, Sikh, Jain, Rastafari, Bahá'í terms | `rank_engine.py` L300, `extract.js` (otherReligionHit) |
| 19 | **Jesus Seminar bias** | Vector (the Jesus Seminar vector store) — fixed list (Funk, Crossan, Borg) for count; the section classifier for placement. Stance-blind | `rank_engine.py` L304–308, `families/jesus_seminar.py` |
| 20 | **OT–NT continuity criticism** | Vector (the OT–NT discontinuity vector store) — 7-dimension bias detection on four schools (proof-texting, messianic divergence, Law abrogation, intertestamental evolution) | `rank_engine.py` L311–312, `families/ot_nt_discontinuity.py` |
| 21 | **Mythicist bias** | Vector (the mythicist-framing vector store) — fixed list (Carrier, Price, Doherty) for count; the section classifier for placement. Stance-blind. Raised sensitivity on is_passion | `rank_engine.py` L325–329, `families/mythicist_framing.py` |
| 22 | **Supernatural-worldview criticism** | Vector (the supernatural-worldview 7-dimension vector system) — 7-dimension system: embedding-detected markers + computed metrics. Miracle- AND Passion-scoped, section-aware | `rank_engine.py` L316–321, `families/anti_supernatural.py` |
| 23 | **Secular-materialist presuppositions** | Vector (the secular-materialist vector store) — same 7-dimension system, own database. Miracle- AND Passion-scoped, section-aware. No placement multiplier | `rank_engine.py` L335, `families/secular_materialist.py` |
| 24 | **Wikipedia referencing** | Ref count tiering + DOM inspection for "citation needed" tags / maintenance banners | `rank_engine.py` L339–341 + `_ref_quality_weight()` L611–625, `extract.js` (refCount, hasCitationNeeded) |
| 25 | **No Bible verse cited** | Bible verse regex count = 0 | `rank_engine.py` L344, `extract.js` (verseCount) |

**📌 Tie-break:** alphabetical by raw article title (before comma-to-hyphen substitution).
No verse-count or reference-count secondary keys — this is a deliberate simplification
(see §6.2 below for the tie-break rule). Ties are expected; alphabetical ordering inside a
score-cluster is arbitrary by design, not a claim about relative quality.

---

## 📁 4. Key Files — Complete Map

### ⚙️ 4.1 Scoring pipeline

| File | Role |
|---|---|
| `setup/SKILLS/!TheJesusWebsite-Wikipedia/scripts/rank_engine.py` | Scoring engine. Computes net_score from signals, writes all deliverable files, generates scoring-export.json. |
| `setup/SKILLS/!TheJesusWebsite-Wikipedia/scripts/extract.js` | Harvest script. Injected into Wikipedia pages via Headless Chrome. DOM + regex extraction of ~40 raw signal fields. |
| `database/scoring-export.json` | The shipped artifact. 255 articles x 25 signal contributions x signal dictionary. Committed to git, consumed by import script and frontend. |

### 🧪 4.2 Vector classifier

| File | Role |
|---|---|
| `Wikipedia algorithm/classifier/scorer.py` | Separation ratio computation + tier assignment (+10/−5/0/0). Both adjacency and block-structure functionals. |
| `Wikipedia algorithm/classifier/labeler.py` | Paragraph splitting, embedding, FAISS querying, label assignment (data/interp/neither/other). |
| `Wikipedia algorithm/classifier/stores.py` | FAISS store management: Embedder (MiniLM ONNX), VectorStore, StoreManager (4 stores). |
| `Wikipedia algorithm/classifier/config.py` | Store names, exemplar and bucket-label paths, retrieval size (`TOP_K`), negative-match threshold and the paragraph thresholds (`t_data`, `t_close`, `t_interp`, `t_register`). Measured values are in `CLASSIFIER_CALIBRATION.md`. |
| `Wikipedia algorithm/classifier/export.py` | Batch export to bucket-labels.json. |

### 👪 4.3 Vector families (9 families, each in `families/`)

| File | Signal |
|---|---|
| `families/balanced_debate.py` | Row 5 — Balanced debate |
| `families/anti_supernatural.py` | Row 22 — Supernatural criticism |
| `families/ot_nt_discontinuity.py` | Row 20 — OT–NT criticism |
| `families/mythicist_framing.py` | Row 21 — Mythicist bias |
| `families/jesus_seminar.py` | Row 19 — Jesus Seminar bias |
| `families/secular_materialist.py` | Row 23 — Secular-materialist |
| `families/confessional_balance.py` | Row 17 — Confessional balance (reuses balanced-debate store) |
| `families/literary_analysis.py` | Row 10 — Literary analysis |
| `families/gnostic_over_emphasis.py` | Row 16 — Gnostic over-emphasis |

### 📚 4.4 Exemplars and vector stores

| Path | Contents |
|---|---|
| `exemplars/` | 24 JSONL files, 693 hand-authored exemplar passages |
| `vector-stores/` | FAISS indexes + JSONL sidecars (8 family stores + 4 utility stores). ~700 KB. |
| `vector-family-thresholds.yaml` | Per family: t_fire, t_asym, t_strong, precision and F1 |
| `calibration-sweep.json` | Grid-search results from calibrate.py |

**Classifier stores.** `StoreManager.EXEMPLAR_FILES` in `classifier/stores.py` loads one positive and one negative file per store. Each file holds `id`, `text` and `type`.

| Store | Positive file (count) | Negative file (count) | Positive holds | Negative holds |
| :-- | :-- | :-- | :-- | :-- |
| `data-bucket` | `data-bucket-positive.jsonl` (80) | `data-bucket-negative.jsonl` (12) | Dated facts, places, texts and finds | Debate and argument about those facts |
| `close-analysis` | `close-analysis-positive.jsonl` (80) | `close-analysis-negative.jsonl` (20) | Close reading of wording, verses and structure | Consensus, dating and historiography |
| `interpretation-bucket` | `interpretation-bucket-positive.jsonl` (80) | `interpretation-bucket-negative.jsonl` (12) | Scholarly debate and meaning | Consensus statements and established fact |
| `register` | `register-positive.jsonl` (35) | `register-negative.jsonl` (27) | Narrative and historical prose that is class-bearing | Prose that carries no class: estimates, logistics, background |

**Keys of `bucket-labels.json`.** `classifier/export.py` writes one object per article title with these keys. A failed article has `error: true`, empty `paragraphs`, `separation` 0.0, `tier` 0, `label_source` `embedding_fallback`, and no `tier_state` key.

| Key | Holds |
| :-- | :-- |
| `paragraphs` | One label per body paragraph: `data`, `close`, `interpretation`, `other` or `neither` |
| `paragraph_texts` | The paragraph text, in the same order as `paragraphs` |
| `separation` | Separation ratio of the article |
| `tier` | Tier value that Signal 3 scores |
| `tier_state` | Tier state name for the article |
| `label_source` | `llm` or `embedding_fallback` |
| `embedding_tier_state` | Tier state from the embedding classifier; null when `label_source` is `embedding_fallback` |

### 🥇 4.5 Gold set (frozen ground truth)

| File | Contents |
|---|---|
| `gold-set-section-classifier.csv` | 36 articles with per-paragraph labels + tier assignments |
| `gold-set-vector-families.csv` | 192 rows across 10 families: per-article signal-fires judgement |
| `gold-set-negative-controls.csv` | 34 cases where the keyword detector misfires — regression test set |

### 🛡️ 4.6 Import and validation

| File | Role |
|---|---|
| `api/scripts/import-wikipedia-scoring.js` | Validates and imports scoring-export.json into SQLite. Single transaction, all-or-nothing. |
| `api/tests/import-wikipedia-scoring.test.js` | Test suite: deriveCap, validateContribution, validateArticle, purge-missing, pending-cap logic. |
| `api/tests/wikipedia-extraction.test.js` | Tests for extract.js signal harvesting (maps, religious art conditionals). |
| `api/tests/wikipedia-routes.test.js` | Route tests asserting encoded `E-*` error shape. |

### 🎨 4.7 Frontend

| File | Role |
|---|---|
| `frontend/assets/js/utils/wikipedia-signals.js` | SIGNAL_DICTIONARY (25 entries in the weights table order), fulfilmentRatio, buildStatement. |
| `frontend/assets/js/wikipedia.js` | Grid rendering (buildGridWidget, 5×5 cells, colour intensity tiers), freshness line, copy button, keyboard navigation. |
| `frontend/assets/js/wikipedia.test.js` | Grid regression tests: cell classes, tooltip patterns, pending-cell treatment. |
| `frontend/assets/js/utils/wikipedia-signals.test.js` | 25 entries in weights-table order. |

### 📄 4.8 Specification documents

| File | Role |
|---|---|
| `ALGORITHM_GUIDE_the_what.md` | Three-stage pipeline spec (pool → select → rank) and the authoritative weights table. This document (`_the_how.md`) covers the technical pipeline; where the two disagree on a detection detail, fix the drift rather than assuming either wins by default. |
| `DATA_INTERPRETATION_TIERS.md` | The linguistic definition of the two classes (data and interpretation) that Signal 3 and the LLM labeller are both built from. |
| `CLASSIFIER_CALIBRATION.md` | Auto-generated calibration measurement record (not hand-maintained). |
| `VALIDATION_REPORT.md` | Auto-updated validation history. |
| `CLASSIFIER_DIAGNOSIS.md` | Auto-generated diagnostic measurements (current state, register-gate audit, paragraph-level confusion matrices). |
| `CLASSIFIER_EXPERIMENTS.md` | Past experiments and the rules each was made under (bake-off, held-out, paragraph head). |
| `GOLD_SET_README.md` | Gold set structure and content. |
| `GOLD_SET_LABELLING_PROCEDURE.md` | How the gold set was built: 14 agents, single-rater, frozen labels. |
| `CATEGORY_FLAGS_VALIDATION.md` | Category flag detection rules and behavioural effects. |
| `extraction-signals.md` | Non-vector signal documentation for `extract.js`. |

### 💾 4.9 Data files

| File | Contents |
|---|---|
| `candidate-pool.tsv` | 513 candidate articles (title, URL, ranking). |
| `excluded-titles.txt` | 26 permanently excluded titles. |
| `Wikipedia Articles.csv` | 255 ranked articles (title, URL, ranking) — comma→hyphen substituted, %2C-encoded URLs. |

---

## 🔐 5. Invariants

- **Σcontributions = net_score** for all 255 articles. Verified on every export write; import script rejects on mismatch.
- **25 signals always, 5×5 grid always.** No signal is removed even when pending. The grid geometry never changes.
- **the weights table row order is load-bearing.** Signal dictionary, grid cell order, and the visual gradient (earn → lose) all depend on it.
- **Category flags are computed once per article.** Every downstream signal reads the same six booleans. A single flag error propagates silently.
- **Import is all-or-nothing.** Validation happens before any DB write. A single invalid article aborts the entire import.
- **The gold set is frozen.** Disagreement means the store gets revised, never the label.
- **The VPS has no scoring runtime.** All ML work happens offline. The only thing that ships is a validated JSON file.

---

## 📊 6. Ranking Mechanics

### 6.1 Net score computation

`net_score` = **plain integer sum** of all 25 signal contributions. No further
weighting, normalisation, or scaling. Every contribution is already capped and
already multiplied by any category conditional or placement multiplier that
applies before it enters the sum.

**Multiplier truncation:** where a placement multiplier produces a fraction, the
result **truncates toward zero** (a halved single mythicist hit is −1, not −2
and not −1.5). Truncation happens once, immediately after the multiplier, before
the contribution enters the sum.

Σcontributions must equal `net_score` exactly — verified at write time by the
export path and re-verified by the import script. A rounding step anywhere in
the pipeline is a bug.

### 6.2 Sort order and tie-break

Articles are sorted by `net_score` **descending**. Rank 1 = highest score; the
last rank equals the article count.

**There is no tie-break signal.** Articles with equal `net_score` are ranked
alphabetically by raw article title (before the comma-to-hyphen substitution
applied to output files). The sort uses the composite key `(−net_score, title)`
so ranking is fully deterministic — it does not depend on row order in the
source data, dictionary iteration order, or sort stability.

Ties are expected; alphabetical ordering inside a score-cluster is arbitrary by
design, not a claim about relative quality.

### 6.3 Category-dependent maximum scores

Every article has a theoretical maximum determined by its category flags — the
highest score it could reach if every positive signal fired at its cap and every
negative scored 0. This is what the copy button's *"X of a possible Y"* line
reports.

| Category | Max | Key differences |
|---|---|---|
| **Teaching** | **85** | +8 manuscripts, +6 commentary, +6 literary analysis |
| **Location** | **82** | +8 archaeology (location bonus) |
| **Book (Bible)** | **80** | +8 manuscripts, +6 literary analysis; no commentary |
| **Parable** | **80** | +6 commentary, +6 literary analysis; reduced ancient-historian cap (+3) |
| **Other** | **76** | No category-specific bonuses |

Row 3 contributes +10 in all categories. Row 24 contributes 0 to the
theoretical maximum — reaching the commentary cap (+6, six citations) plus the
journal/book cap (+4) requires roughly ten or more references, which puts the
article in the 10+ tier at 0. The niche tiers (+3 at 1–4 refs, +1 at 5–9) exist
to lift *short* articles toward the ceiling, not to raise the ceiling itself.

---

## 🎨 7. Frontend Widget

The frontend renders every article's score as a **5×5 grid widget** on
`debate/wikipedia.html`. This section describes the widget's visual behaviour,
layout, and data contracts.

### 7.1 5×5 grid rendering

- **25 cells always, 5×5 grid always.** One cell per signal, in the weights table row order:
  left-to-right, top-to-bottom. Row 1 of the weights table is the top-left cell;
  row 25 is the bottom-right.
- The order is load-bearing: because the weights table orders by weight magnitude (strongest
  positive first, strongest negative last), the grid reads as a visual gradient —
  top-left = earn points, bottom-right = lose points.
- The grid is a CSS Grid: `grid-template-columns: repeat(5, 1fr)`. It never
  reflows to a different column count. Only cell size changes by viewport.
- Cells are square with `var(--radius-sm)` corners; numbers use `--text-2xs`
  with tabular figures (`font-variant-numeric: tabular-nums`).

| Viewport | Cell | Gap | Grid total |
|---|---|---|---|
| ≥768px | 26px square | 3px | ~142px |
| <768px | 22px square | 2px | ~118px |

### 7.2 Cell display rules

**Positive cells** — show the number (no `+` sign). Blue intensity encodes
fulfilment via four CSS class tiers:

| Fulfilment | Intensity | Meaning |
|---|---|---|
| `≥ 0.95` | Brightest blue, `font-weight: 600` | Signal fired at its cap |
| `0.60 – 0.94` | Strong blue | Most available credit earned |
| `0.30 – 0.59` | Mid blue | Partial credit |
| `> 0 – 0.29` | Dimmest blue (still ≥4.5:1 contrast) | Minimal credit |

Fulfilment = `|contribution| / |cap|`, clamped 0..1. The brightness ramp is a
lightness/alpha ramp on a single hue (`--info`, `#3D4F6B`), not four unrelated
colours. Four tokens (`--grid-blue-1` … `--grid-blue-4`, dimmest → brightest)
are defined in `variables.css`.

**Negative cells** — show the number **with** its minus sign, in `--error`
(`#8B3D3D`) at a single intensity (no fulfilment ramp). `font-weight: 600` so
they draw the eye. A penalty is a penalty; graduating it by fulfilment would
imply a partial penalty is visually milder, which is the wrong reading.

**Empty cells** — no number displayed. Background one step darker than the
surrounding surface (`--bg-surface-alt`) with a faint `--border` outline.
Tooltip still fires on hover/focus showing the signal's name. A reader must be
able to discover what a cell *would* have measured, even when the article scored
nothing for it.

### 7.3 Document score panel

Sits immediately right of the grid, showing `net_score` — the plain sum of all
25 contributions. The number alone, no label, no suffix, `--text-lg`,
`font-weight: 600`, tabular figures.

Colour bands:

| Band | Score | Colour |
|---|---|---|
| **Green** | `≥ 50` | `--success` (`#3D5A3D`) |
| **Yellow** | `25 – 49` | `--warning` (`#8B6F3D`) |
| **Red** | `≤ 24` | `--error` (`#8B3D3D`) |

Colour applies to the number with a subtle tinted background at ~8% alpha and a
1px border at ~30% — a quiet chip, not a filled badge. The scholarly tone of the
site rules out a saturated block of colour. Colour is never the only signal
(WCAG): the number is always present and always legible.

Tooltip on hover/focus: `"Document score: <n>"`.

### 7.4 Tooltips

- **Content:** the signal's official name only. No weight, cap, count, or
  "not triggered" text. Full detail lives in the copy text and agent JSON.
- Styling: dark background (`--text-primary`), light text (`--bg-primary`),
  `var(--radius-sm)`, `var(--text-2xs)`, `--shadow-md`.
- Positioned above the cell; fades in with `translateY(4px) → 0`.
- Fires on **hover and keyboard focus** alike — every cell is keyboard reachable.
- **Touch devices get no tooltips** — gated on `@media (hover: hover) and
  (pointer: fine)`, not on viewport width. No tap-to-reveal, no long-press.
  The copy button provides more detail than any tooltip on one tap.

### 7.5 Copy format

The copy button (Feather `copy` icon, `.wikipedia-signal-copy`) produces plain
text with no markdown:

```
Pool of Bethesda — reliability score 54

Scored signals:
  Bible verses cited .................. +12  (full credit, cap +12)
  Data/interpretation split ............ +10  (clear split)
  ...

Not scored: Ante-Nicene authors, Scholarly commentary, ...

Net score: 54 of a possible 82 for this article type.
Source: thejesuswebsite.org/debate/wikipedia
```

Rules:
- Scored signals first, in the weights table row order, contributions aligned.
- Unscored signals listed together at the end by name.
- The "possible" figure is the category maximum from §6.3.
- Success state: checkmark + `.is-copied` for 1.5s.

### 7.6 Agent JSON

An invisible `<script type="application/json" class="agent-data"
data-agent-readable="true">` block per article. **All 25 signals are present**,
including unfired ones (`"fired": false`, `"contribution": 0`). Key fields:

| Field | Description |
|---|---|
| `article` | Article title |
| `url` | Wikipedia URL |
| `rank` | Numerical rank (1–255) |
| `net_score` | Plain sum of all 25 contributions |
| `score_band` | `"green"` / `"yellow"` / `"red"` (so agents never re-implement the §7.3 boundary rule) |
| `category_maximum` | Category-dependent ceiling (§6.3) |
| `category_flags` | Array of active flags (e.g. `["is_location"]`) |
| `grid` | `{ "rows": 5, "columns": 5, "order": "weights_table_row_order" }` |
| `signals[]` | Array of 25 objects, each with `row`, `grid_position`, `key`, `name`, `contribution`, `cap`, `fulfilment`, `polarity`, `fired`, `statement` |

Contributions must sum exactly to `net_score` — verified at render time. A
mismatch is a bug and fails loudly in tests.

### 7.7 Page layout

The page uses a **row-based layout**: one row per article, with five CSS Grid
columns that align vertically down the whole page so grids form continuous
visual columns for at-a-glance comparison:

| Column | Width | Content |
|---|---|---|
| Rank | `2.5rem` fixed | Rank number, `--text-muted`, right-aligned |
| Title | `1fr` | Article title, linked, with external-link icon; truncates with ellipsis |
| Grid | `auto` fixed | The 5×5 signal grid (§7.1) |
| Score | `auto` fixed | Document score panel (§7.3) |
| Copy | `34px` fixed | Copy button |

Container: `max-width: 1100px`, centred.

**Column header row:** a single header sits above the first article row (`Rank` ·
`Article` · `Signals` · `Score`; copy column unlabelled). Renders at ≥768px only;
hidden below. Sits **outside** the `<ol>` (as a sibling `<div>`) so it doesn't
become list item 1. Marked `aria-hidden="true"` — it's a visual affordance only.

**Responsive breakpoints:**

| ≥1024px | Full five-column row |
| 768–1023px | Compressed row; title absorbs the loss; 22px cells |
| <768px | Stacked: title on line 1, grid + score + copy on line 2; grid stays 5×5 at 22px |

### 7.8 Accessibility

- The grid is a **table of values**, not decoration. Rendered with `role="table"`
  / `role="row"` / `role="gridcell"`, or as a real `<table>` with visually-hidden
  headers. A screen reader must be able to walk it.
- Each cell exposes an accessible name: `"<signal name>: <contribution>"`, or
  `"<signal name>: not scored"` when empty.
- **Roving tabindex:** one tab stop per grid; arrow-key navigation within.
  Keyboard users aren't forced through 25 stops per article.
- Colour is never the sole carrier of meaning: numbers are always printed, the
  band is always accompanied by its number, negatives always carry a minus sign.
- Every number at every intensity tier clears WCAG AA 4.5:1 contrast.
- `prefers-reduced-motion`: tooltip fades become instant. No other motion exists
  in the widget.
- The list remains semantically an `<ol>` — rank order survives for screen
  readers regardless of visual layout.

---

## 🚧 8. Row 3 and Row 10 — how each is scored

### 📊 8.1 Row 3 — Data/interpretation split (+10 / −5 / 0 / 0)

**What it does.** This is the dominant matrix signal — the axis the
whole rubric is built on. A four-store classifier (MiniLM ONNX + FAISS) labels
every body paragraph as `data`, `close`, `interpretation`, or `neither`,
computes a separation ratio (data+close collapsed as "descriptive" vs.
interpretation), and assigns a tier: +10 for a clean split, −5 when both are
present but interleaved (the worst outcome), 0 when only one side is present
or there aren't enough class-bearing paragraphs.

**Source.** `scripts/jev_pilot_label.py` labels every paragraph as data or
interpretation into `jev-corpus.json`, and `scripts/import_jev_labels.py` turns that
file into `labels-corpus.json`. Jev matches 131 of the 136 human gold paragraphs (96%),
but that gold also shaped the rules, so the figure is not an independent test. `classifier/llm_labels.py` and `export.py` convert those labels
into `bucket-labels.json` with `label_source` set to `llm`, so Signal 3 scores
from them. The embedding classifier is kept as a cross-check only. Its tier
accuracy is in `CLASSIFIER_CALIBRATION.md`, reported with no pass mark.

**Weights.** The tier weights above (+10/−5/0/0) are implemented end to end in
`classifier/config.py`, `rank_engine.py`, `import-wikipedia-scoring.js`, the
frontend signal dictionary and their tests. `OPERATOR_GUIDE.md` lists the files.

### 📖 8.2 Row 10 — Literary analysis (+6 / +4)

Uses the vector family store: 80 positive + 60 negative exemplars, at
t_fire=0.56. A single
vector-embedding store trained on literary-analysis passages — narrative criticism,
rhetorical devices (inclusio, chiasm, parallelism), genre conventions, intertextual
allusion, reader-response, form-critical segmentation. Tiered by article category:
+6 for parable/teaching/Bible-book articles, +4 for all others.

The `rank_engine.py` loader reads `vector-family-scores.json` for this signal.
The family must clear the ≥0.80 precision floor on the literary-analysis gold set.

### 🛠️ 8.3 How the system handles a pending signal

- Every signal, pending or not, remains a full member of `KNOWN_SIGNAL_KEYS`
  (25 entries) and `SIGNAL_DICTIONARY`.
- Pending keys are listed in `PENDING_SIGNAL_KEYS` in the import script,
  exempting them from the all-zero integrity check (every other signal must
  have ≥1 non-zero value across the corpus or the import aborts). See §2.5
  above for the current list and why each key is on it.
- `data_interp_split`'s cap stays at its real weight while the
  `data_interp_pending` flag is true (only when `bucket-labels.json` is
  absent). Every category-flag-derived cap counts toward `max_possible`
  regardless of pending status, so a pending signal's weight still counts
  toward the ceiling.
- Pending signals render as ordinary empty cells in the 5×5 grid — identical
  styling and tooltip to any signal that simply didn't fire. The distinction
  between "pending" and "measured, didn't fire" lives only in documentation.
- This document records the mechanism. The open blockers for each pending
  signal are listed in `setup/ISSUES/issues.md`.
