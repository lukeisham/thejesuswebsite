# Section Classifier — Wikipedia v2 Ranking Pipeline

Sets up and runs the offline section classifier that labels each Wikipedia article paragraph as data, interpretation or neither. Its labels let the ranking reward articles that keep evidence apart from interpretation.

> **Entry point:** the skill `setup/SKILLS/!TheJesusWebsite-Wikipedia/skill.md` runs the whole Wikipedia list (check/add/exclude/rescore). The reference docs in this folder are `ALGORITHM_GUIDE_the_what.md` (what qualifies for the list, and the weights table in Stage 3) and `ALGORITHM_GUIDE_the_how.md` (the pipeline and per-signal detection methods). For plain "what do I say to make X happen" instructions (adjust a weight, add/remove an article, report a scoring error), see `OPERATOR_GUIDE.md`.

## 1. Quickstart

Every step runs from the `Wikipedia algorithm/` folder, the folder that holds this README. Each step names its working directory.

### 1.1 Create a virtual environment and install dependencies

**Run from:** `Wikipedia algorithm/`

```bash
python3 -m venv .venv
source .venv/bin/activate
pip install -r ../requirements.txt -r vector-sidecar/requirements.txt pytest
```

### 1.2 Download the MiniLM ONNX model

**Run from:** `Wikipedia algorithm/`

```bash
python3 classifier/download_model.py
```

This is a one-time setup step. It downloads the FP32 ONNX export of `all-MiniLM-L6-v2` (`model.onnx`, ~87 MB) and its `vocab.txt` (~226 KB) into `classifier/model/`. To fetch the model with its pinned SHA-256 check instead, see `classifier/README.md`.

### 1.3 Run the tests

**Run from:** `Wikipedia algorithm/`

```bash
.venv/bin/python -m pytest -q
```

This runs every Python test in the folder, including `vector-sidecar/tests/`. The tests are deterministic and need no model. They must pass before any store-building or gold-set validation.

### 1.4 Build the vector stores

**Run from:** `Wikipedia algorithm/`

```bash
python3 -c "
from classifier.stores import StoreManager
mgr = StoreManager()
mgr.build_all()
"
```

This embeds the seed exemplars from `exemplars/` and saves the four shared stores to `vector-stores/`.

### 1.5 Classify an article

**Run from:** `Wikipedia algorithm/`

```python
from classifier.stores import StoreManager
from classifier.labeler import classify_paragraphs, get_labels_only
from classifier.scorer import score_article

mgr = StoreManager()
mgr.build_all()

with open("path/to/article.txt") as f:
    text = f.read()

labelled = classify_paragraphs(text, mgr)
labels = get_labels_only(labelled)
result = score_article(labels)

print(f"Tier: {result['tier']:+d}")
print(f"Separation: {result['separation']:.3f}")
print(f"Labels: {labels}")
```

### 1.6 Export bucket labels

**Run from:** `Wikipedia algorithm/`

```bash
python3 scripts/export_bucket_labels.py
```

## 2. Directory structure

Paths are relative to `Wikipedia algorithm/`.

```
Wikipedia algorithm/
├── classifier/        # Section classifier: config, tokenizer, stores, labeler, scorer,
│                      #   paragraph_head.py, llm_labels.py, download_model.py
│   └── model/         # vocab.txt, plus model.onnx after the download
├── exemplars/         # 24 JSONL files: positive and negative examples for each store
├── vector-stores/     # Built FAISS indexes: 4 shared stores and 8 family folders
├── families/          # One module per signal family, plus registry.py
├── scripts/           # Export, calibration, gold-set and labelling tools
├── tests/             # Tests for scripts and calibration (validate-gold-set.test.js runs under node)
├── vector-sidecar/    # FastAPI service that serves the stores, with its own requirements.txt
└── *.csv, *.json      # Gold sets, scoring exports and calibration results
```

## 3. Regenerating vector stores

Whenever an exemplar file changes, regenerate the stores. **Run from:** `Wikipedia algorithm/`

```python
from classifier.stores import StoreManager
mgr = StoreManager()
mgr.force_rebuild()
```

## 4. Dependency footprint

| Item | Source | Detail |
| :-- | :-- | :-- |
| Runtime packages | `../requirements.txt` (repo root) | onnxruntime, faiss-cpu and numpy; openai is for offline LLM labelling only |
| Sidecar packages | `vector-sidecar/requirements.txt` | Adds fastapi and uvicorn |
| Classifier model | `classifier/model/model.onnx` | FP32 ONNX, ~87 MB, excluded from git |
| Vocabulary | `classifier/model/vocab.txt` | ~226 KB, tracked in git |
| Measured install size | `CLASSIFIER_CALIBRATION.md` | See its "Dependency Footprint Measurement" section |

The requirements do not include torch, sentence-transformers, lancedb, scikit-learn or tokenizers.
