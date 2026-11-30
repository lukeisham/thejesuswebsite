# Wikipedia ranking pipeline

The pipeline ranks a fixed list of Wikipedia articles on Jesus by how well each substantiates its content, then publishes the ranking on the site. Offline scoring makes the ranking. The server imports it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `https://en.wikipedia.org/w/api.php` | `service` | Wikipedia, the public API that `rank_engine.py` reads article text from |
| `JEV_URL` | `service` | Jev, an outside API that labels each paragraph (`jev_pilot_label.py`) |
| `DEEPSEEK_URL` | `service` | DeepSeek, an outside API that gives a second set of paragraph labels (`jev_pilot_label.py`) |
| `/query` | `service` | The Node API, through `api/lib/vector-sidecar-client.js`, which sends free text to the sidecar |
| `/var/www/thejesuswebsite-vector-store/` | `snapshot` | `scripts/sync-vector-stores.sh`, which copies the stores and the model to the VPS by rsync |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `queryFamily`, `VectorSidecarError` | `export` | Wikipedia list |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `scripts/pm2-apply.js` | `service` | Deploy and server |

## 4. Cross-module behaviour

| Must hold | Why | Breaks silently if violated |
|---|---|---|
| Scoring never runs on the VPS (D-018) | `deploy.sh` is Node-only — no Python, pip, or venv in the deploy path | Someone wires a Python step into deploy and the next VPS provisioning silently lacks the runtime to run it |
| The article list only changes when Luke names an article (D-012) | An automatic top-up would re-pool and re-score articles that nobody asked to touch | The fixed list quietly drifts every time someone runs the wrong command |
| The vector classifier's paragraph labels are the *only* section buckets used by placement-sensitive signals (D-012) | There is no heading-based fallback | Reintroducing heading-based bucketing anywhere silently double-defines "what counts as data vs. interpretation" |
| `database/scoring-export.json` is the complete article list for the VPS | `deploy.sh` runs the import with `--purge-missing` whenever the export or the import script changed. The import deletes articles whose URL is not in the export and overwrites title and rank | An article added or re-ranked in the admin is deleted or reset at the next deploy that re-imports. No error appears |
| The sidecar reads its stores from `/var/www/thejesuswebsite-vector-store/`, a sibling of the git working tree. `ecosystem.config.js` sets that path and `scripts/sync-vector-stores.sh` fills it with rsync | `git reset --hard` in each deploy rewrites the working tree and never touches a sibling directory | Rebuilding stores locally without re-running the rsync leaves the VPS serving stale vectors. The classifications are wrong and no error appears |
| Only `Wikipedia algorithm/classifier/paragraph-head.json` is loaded by `scoring_rule="head"`, and only `Wikipedia algorithm/scripts/train_paragraph_head.py` writes it. The experiment heads (files whose names start with `paragraph-head-twoclass-`) are output and are never copied there without a logged decision. Guide test: `api/tests/guide-wikipedia-ranking-pipeline.test.js` | A script that writes the live head changes how every article is scored with no change to the scoring code | The scorer changes with no test failing and the ranking shifts at the next export |
| The ONNX model reaches the VPS by rsync only. `.gitignore` excludes it, while the small index and JSONL files are also tracked in git | `scripts/sync-vector-stores.sh` copies it from `Wikipedia algorithm/classifier/model` | A deploy alone never updates the model on the VPS |
| Changes to the list or the rubric go through the skill (`setup/SKILLS/!TheJesusWebsite-Wikipedia/skill.md`), which holds the step order and the gate logic | Running a `rank_engine.py` subcommand alone skips the checks that the skill runs first | A list or rubric change lands with no consistency check and no error |
| A new scoring signal is added in this order: the weights table in `ALGORITHM_GUIDE_the_what.md`, the detector in `rank_engine.py` and `extract.js`, then `KNOWN_SIGNAL_KEYS` in `import-wikipedia-scoring.js` | The doc, the engine and the import agree on the valid signal keys | An article with a key the import does not know is rejected, so the new signal never reaches the site |
| `RUBRIC` in `llm_prompts.py` and `JEV_CRITERIA` in `jev_pilot_label.py` say the same thing | `jev_pilot_label.py` repeats the production rubric in short form, so the head labels match what the scorer applies | The head is trained on labels that the production rubric does not define. No error appears |
| A vector family threshold is set only by re-running calibration against the frozen gold set. A gold-set label is never changed to fit a threshold | The gold set is the fixed test that the threshold must pass | The vector signals pass the test because the test moved. No error appears |
| The sidecar listens on `127.0.0.1` only, so the Node API, through `api/lib/vector-sidecar-client.js`, is the only way in | The sidecar has no network listener of its own | A bind to another address exposes the sidecar to the network with no error |
| Raw output from Jev and DeepSeek stays outside git. `jev_pilot_label.py` writes it to files that `.gitignore` excludes | The output holds paragraph text from outside sources | Raw label output lands in a commit |
