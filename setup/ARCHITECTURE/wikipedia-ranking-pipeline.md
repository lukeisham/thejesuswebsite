# Wikipedia ranking pipeline

The pipeline ranks a fixed list of Wikipedia articles on Jesus by how well each substantiates its content, then publishes the ranking on the site. Offline scoring makes the ranking. The server imports it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `https://en.wikipedia.org/w/api.php` | `service` | Wikipedia, the public API that `rank_engine.py` reads article text from |
| `JEV_URL`, on `https://api.typesafe.ai` | `service` | Jev, an outside API that labels each paragraph (`jev_pilot_label.py`) |
| `DEEPSEEK_URL`, on `https://api.deepseek.com` | `service` | DeepSeek, an outside API that gives a second set of paragraph labels (`jev_pilot_label.py`) |
| `/query` | `service` | The Node API, through `api/lib/vector-sidecar-client.js`, which sends free text to the sidecar |
| `/var/www/thejesuswebsite-vector-store/` | `snapshot` | `scripts/sync-vector-stores.sh`, which copies the stores and the model to the VPS by rsync |
| `DEEPSEEK_API_KEY` | `snapshot` | Process environment, for the labelling scripts |
| `VECTOR_SIDECAR_URL` (default `http://127.0.0.1:8901`) | `snapshot` | Process environment, for `api/lib/vector-sidecar-client.js` |
| `VECTOR_STORE_DIR`, `MODEL_DIR`, `MAX_TEXT_LENGTH`, `VECTOR_SIDECAR_THREADS` and `VECTOR_SIDECAR_MAX_CONCURRENT` | `snapshot` | Process environment, for the sidecar |
| `vocab.txt`, the tokenizer word list beside the model | `snapshot` | The model folder |
| Gold sets: `gold-set-section-classifier.csv`, `gold-set-three-tier.csv` and `gold-set-vector-families.csv` | `snapshot` | Hand labels in `Wikipedia algorithm/` |
| Exemplars: `data-bucket-positive.jsonl`, `data-bucket-negative.jsonl`, `close-analysis-positive.jsonl`, `close-analysis-negative.jsonl`, `interpretation-bucket-positive.jsonl`, `interpretation-bucket-negative.jsonl`, `register-positive.jsonl`, `register-negative.jsonl`, `literary-analysis-positive.jsonl` and `literary-analysis-negative.jsonl` | `snapshot` | `Wikipedia algorithm/exemplars/` |
| `excluded-titles.txt`, the titles that stay off the list | `snapshot` | The `exclude` command of `rank_engine.py` |
| Label files: `jev-corpus.json`, `labels-corpus.json`, `labels-corpus-deepseek.json`, `labels-requests.jsonl` with its `.stats.json` file, and `bucket-labels.json` | `snapshot` | An earlier labelling or classifier run |
| Results: `held-out-calibration-result.json`, `paragraph-head-result.json` and `vector-family-scores.json` | `snapshot` | An earlier calibration, training or scoring run |
| `vector-family-thresholds.json`, the measured threshold and precision of each vector family | `snapshot` | A calibration run |
| Audit files: `audit-sample.json`, `audit-articles.json` and `claude-labels-first4.json` | `snapshot` | `Wikipedia algorithm/audit/` |
| `.calibrate-fetch-cache.json` and `.extract-gold-cache.json`, saved article fetches | `snapshot` | An earlier run |
| `wiki-bulk-paste.txt`, which `verify` compares with the article list | `snapshot` | An earlier `rank_engine.py` run |
| `.rescore-progress.jsonl`, from which an interrupted rescore resumes | `snapshot` | An earlier `rank_engine.py` run |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `queryFamily`, `VectorSidecarError` | `export` | Wikipedia list |
| `Wikipedia algorithm/vector-sidecar/requirements.txt`, the sidecar's Python packages | `snapshot` | Deploy and server |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `https://huggingface.co` | `service` | Outside (Hugging Face model download) |

## 4. Cross-module behaviour

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Scoring never runs on the VPS (D-018). Why: `deploy.sh` is Node-only, with no Python, pip, or venv in the deploy path. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `deploy.sh`, the VPS | Someone wires a Python step into deploy and the next VPS provisioning silently lacks the runtime to run it |
| 2 | The article list only changes when Luke names an article (D-012). Why: an automatic top-up would re-pool and re-score articles that nobody asked to touch | The article list, `database/scoring-export.json` | The fixed list quietly drifts every time someone runs the wrong command |
| 3 | The vector classifier's paragraph labels are the *only* section buckets used by placement-sensitive signals (D-012). Why: there is no heading-based fallback | Placement-sensitive signals in `rank_engine.py` | Reintroducing heading-based bucketing anywhere silently double-defines "what counts as data vs. interpretation" |
| 4 | `database/scoring-export.json` is the complete article list for the VPS. Why: `deploy.sh` runs the import with `--purge-missing` whenever the export or the import script changed. The import matches each row on `wikipedia_import_url`, or on `wikipedia_article_url` when the import URL is NULL. It deletes each published article whose key is not in the export, and it overwrites rank only | `deploy.sh`, `api/scripts/import-wikipedia-scoring.js` | An article added or re-ranked in the admin is deleted or reset at the next deploy that re-imports. No error appears |
| 5 | The sidecar reads its stores from `/var/www/thejesuswebsite-vector-store/`, a sibling of the git working tree. `ecosystem.config.js` sets that path and `scripts/sync-vector-stores.sh` fills it with rsync. Why: `git reset --hard` in each deploy rewrites the working tree and never touches a sibling directory | `ecosystem.config.js`, `scripts/sync-vector-stores.sh`, `deploy.sh` | Rebuilding stores locally without re-running the rsync leaves the VPS serving stale vectors. The classifications are wrong and no error appears |
| 6 | Only `Wikipedia algorithm/classifier/paragraph-head.json` is loaded by `scoring_rule="head"`, and only `Wikipedia algorithm/scripts/train_paragraph_head.py` writes it. The experiment heads (files whose names start with `paragraph-head-twoclass-`) are output and are never copied there without a logged decision. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `Wikipedia algorithm/scripts/train_paragraph_head.py`, the `scoring_rule="head"` scorer | A script that writes the live head changes how every article is scored with no change to the scoring code. The scorer changes with no test failing and the ranking shifts at the next export |
| 7 | The ONNX model reaches the VPS by rsync only. `.gitignore` excludes it, while the small index and JSONL files are also tracked in git. Why: a deploy alone does not copy the model | `scripts/sync-vector-stores.sh`, `.gitignore`, `Wikipedia algorithm/classifier/model` | A deploy alone never updates the model on the VPS |
| 8 | Changes to the list or the rubric go through the skill (`setup/SKILLS/!TheJesusWebsite-Wikipedia/skill.md`), which holds the step order and the gate logic. Why: running a `rank_engine.py` subcommand alone skips the checks that the skill runs first | `setup/SKILLS/!TheJesusWebsite-Wikipedia/skill.md`, `rank_engine.py` | A list or rubric change lands with no consistency check and no error |
| 9 | A new scoring signal is added in this order: the weights table in `ALGORITHM_GUIDE_the_what.md`, the detector in `rank_engine.py` and `extract.js`, then `KNOWN_SIGNAL_KEYS` in `import-wikipedia-scoring.js`. Why: the doc, the engine and the import must agree on the valid signal keys | `ALGORITHM_GUIDE_the_what.md`, `rank_engine.py`, `extract.js`, `import-wikipedia-scoring.js` | An article with a key the import does not know is rejected, so the new signal never reaches the site |
| 10 | `RUBRIC` in `llm_prompts.py` and `JEV_CRITERIA` in `jev_pilot_label.py` say the same thing. Why: `jev_pilot_label.py` repeats the production rubric in short form, so the head labels match what the scorer applies | `llm_prompts.py`, `jev_pilot_label.py` | The head is trained on labels that the production rubric does not define. No error appears |
| 11 | A vector family threshold is set only by re-running calibration against the frozen gold set. A gold-set label is never changed to fit a threshold. Why: the gold set is the fixed test that the threshold must pass. The blind round file `gold-set-fresh-blind.csv`, which `sample_fresh_gold.py` writes for the owner to label, is never overwritten, because it may hold the owner's labels | The frozen gold set, the calibration run, `sample_fresh_gold.py` | The vector signals pass the test because the test moved. No error appears |
| 12 | The sidecar listens on `127.0.0.1` only, so the Node API, through `api/lib/vector-sidecar-client.js`, is the only way in. Why: the sidecar has no network listener of its own. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `api/lib/vector-sidecar-client.js`, the sidecar process | A bind to another address exposes the sidecar to the network with no error |
| 13 | The raw Jev labels of the corpus are kept in git, in `jev-corpus.json` (D-105). It holds no paragraph text. Other raw output from Jev and DeepSeek stays outside git, in files that `.gitignore` excludes. Why: that output holds paragraph text from outside sources | `jev_pilot_label.py`, `.gitignore` | The labels are lost with one machine, or paragraph text lands in a commit |
| 14 | `tier-calibration-sweep.json` and `gold-set-parse-paragraphs.json` are reports for a person. No script reads them back | The person who calibrates | A script that starts to read one takes values from a run that can be out of date |
| 15 | The signal-check route answers 502, 503 or 504 while the sidecar is down. A 5xx reply from the sidecar counts as down, not as a malformed reply. The other routes keep working, so the page degrades only where the sidecar is needed. Why: the sidecar is the only path to the vectors | `api/routes/wikipedia.js`, `api/lib/vector-sidecar-client.js` | A later "graceful degradation" claim is made for the whole site, and an outage looks like a site-wide failure |
| 16 | The client runs at most 2 sidecar calls at once and queues up to 8. Its 2-second timeout starts only when a queued call gets a slot. The signal-check route also allows 20 calls per minute per IP and 2000 characters of text | `api/lib/vector-sidecar-client.js`, `api/routes/wikipedia.js` | A higher limit lets a burst of callers fill the queue, and the rest get a busy reply with no clear cause |
| 17 | `ecosystem.config.js` starts the sidecar only when its venv Python exists. Without the venv, the sidecar is left out and the deploy does not fail | `ecosystem.config.js`, `scripts/sync-vector-sidecar.sh` | The sidecar stays missing on a new VPS, and the signal-check route fails with no deploy error |
| 18 | The signal-check route accepts the same family names as `FAMILY_STORE_MAP`. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `api/routes/wikipedia.js`, `Wikipedia algorithm/vector-sidecar/family_registry.py` | The route refuses a family that the sidecar knows, or passes on one that the sidecar rejects |
| 19 | The sidecar port is `8901` wherever it is named. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `ecosystem.config.js`, `scripts/pm2-apply.js`, `api/lib/vector-sidecar-client.js` | The sidecar listens where nothing calls it, and the signal check reports it as down |
| 20 | `labels-corpus.json` holds the live labels, and only `import_jev_labels.py` writes it, from `jev-corpus.json`. `llm_label_corpus.py` writes its DeepSeek labels to another file by default. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `import_jev_labels.py`, `llm_label_corpus.py`, `llm_labels.py` | A DeepSeek run replaces the labels that row 3 and the placement signals score from, and no error appears |
| 21 | The fetch cache and the label files are keyed by the real article title, with its commas. `Wikipedia Articles.csv` writes each comma as ` -`, so a reader of that file restores it. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `llm_label_corpus.py`, `rank_engine.py` | The engine finds no labels for a comma title, scores it as pending, and no error appears |
| 22 | The `wikipedia_import_url` column of `wikipedia_articles` is set only by the import, on insert. The admin never writes it. The import matches and purges on it, so an editor can change `wikipedia_article_url` on a published article and the row survives the next import. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `database/schema.sql`, `api/scripts/import-wikipedia-scoring.js`, `api/models/wikipedia.model.js` | An admin write to the import URL, or a column missing from the schema, makes the next import purge an edited published article. No error appears |
| 23 | The `rescore-text` subcommand of `rank_engine.py` recomputes only the text-derived signals, from the stored paragraphs. It needs no browser and no network, and it keeps every other stored signal. `rescore` still fetches every article. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | `setup/SKILLS/!TheJesusWebsite-Wikipedia/scripts/rank_engine.py` | A text-only rule change run as `rescore` re-fetches the whole list. Or the stored non-text signals are overwritten, and no error appears |
