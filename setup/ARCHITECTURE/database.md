# Database

Holds the shape of every stored record, so that a new database and a migrated one accept the same data.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `database/schema.sql`, `database/migrations/` | `service` | Deploy and server |
| `api/scripts/backfill-plain-shadows.js` | `service` | Deploy and server |
| `evidence`, `identifiers`, `challenges`, `responses`, `context_essays`, `blog_posts`, `historiography`, `mla_sources`, `news_articles`, `wikipedia_articles`, `wikipedia_article_signals`, `collections`, `site_settings`, `resources`, `maps`, `map_pins`, `credentials`, `editor_invites`, `analytics`, `geoip_blocks`, `schema_migrations`, `evidence_mla_sources`, `challenge_mla_sources`, `response_mla_sources`, `context_essay_mla_sources`, `blog_post_mla_sources`, `historiography_mla_sources`, `evidence_links_evidence`, `evidence_links_context`, `response_links_evidence`, `response_links_context`, `context_essay_links_evidence`, `context_essay_links_context`, `blog_post_links_evidence`, `blog_post_links_context`, `historiography_links_evidence`, `historiography_links_context`, `identifier_links`, `rich_text_originals`, `evidence_identifiers`, `challenge_identifiers`, `response_identifiers`, `context_essay_identifiers`, `blog_post_identifiers`, `historiography_identifiers`, `response_breakouts`, `essay_breakouts`, `blog_breakouts`, `historiography_breakouts`, `essay_footnotes`, `response_footnotes`, `historiography_footnotes`, `pictures`, `arbor_edges`, `arbor_nodes`, `collection_evidence`, `evidence_fts`, `responses_fts`, `context_essays_fts`, `blog_posts_fts`, `news_articles_fts`, `resources_fts` | `table` | Analytics, Arbor, Collections, Content index, Credentials, Debate and historiography records, Deploy and server, Essay records, Evidence records, Maps, News and blog records, Pictures, Publishing, Resource records, Save records, Search, Site settings, Sources, Wikipedia list |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `normalizeTechnicalName` | `export` | Resource records |
| `validateDocument`, `plainText`, `plainTextFromMarkdown`, `emptyDocument`, `findBrokenAtomics` | `export` | Essay records |
| `db` | `export` | Configuration |
| `DB_PATH`, or the file `thejesuswebsite.db` when it is not set, which `api/scripts/check-rich-text.js` opens read-only | `snapshot` | Configuration |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-database.test.js` covers rows 1 to 3, 5, 6 and 8 by text scan. Row 7 is covered by `api/tests/guide-admin-editor-parts.test.js`. Row 4 is checked for single lists by the guides of the modules that hold them. Each module that stores a table states its own column rules.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `deploy.sh` builds a new database from `schema.sql` and records every migration as applied without running it. Each row that a migration inserts must also reach a new database | Deploy and server | A new server lacks rows that the live one has: the map pages show no maps |
| 2 | `deploy.sh` skips the migrations whose names start with `001_` and `005_` | Deploy and server | A change put into one of those files never reaches the live database |
| 3 | Each table that has `published_draft` limits it to 0 or 1 and starts at 0 | Every model | A new record is public before the admin approves it |
| 4 | An allowed value list (categories, eras, timeline periods) is a `CHECK` in `database/schema.sql`, and the public and admin lists follow it. A new value needs a migration first | Every module with a value list | A value that one side lists and the other does not cannot be chosen or saved |
| 5 | The `abstract` columns and the footnote tables are in no `*_fts` table | Essay records, Debate and historiography records | A changed search trigger leaves results stale, or the next write fails with `SQLITE_CORRUPT_VTAB` |
| 6 | `identifiers` carries `manuscript_date_display`, `manuscript_date_start_year`, `manuscript_date_end_year`, `manuscript_description` and `manuscript_number_key`, with CHECKs that years are never 0, lie between -3000 and 2100, start is not after end, and display date and start year are present together or both absent. A partial unique index on `manuscript_number_key` refuses a duplicate technical name. `identifier_links` holds ordered labelled webpage links per identifier. A partial index matches the chronological manuscript order: published, undated last, start year, end year, id. Migration 059 and `database/schema.sql` state the same columns, CHECKs, table and indexes in the same commit, and the migration copies each manuscript identifier's `http:`/`https:` `external_url` into `identifier_links` labelled `Webpage` only where no identical link exists, so re-running adds nothing. Nothing is dropped | Resource records | A fresh database and a migrated one accept different manuscripts, or a duplicate technical name slips in |
| 7 | Migration 061 and `database/schema.sql` state the same rich-text columns in the same commit: a format marker defaulting to markdown and a plain-text shadow beside essay, response and historiography bodies, blog body, challenge body and summary, and evidence description, with collections gaining the marker and a shadow repeating the description and no behaviour change. The four body full-text indexes are rebuilt over the shadows with triggers watching the exact shadow columns; challenges and historiography stay unindexed. `rich_text_originals` retains each converted field's pre-conversion text and hash until markdown retirement drops it under a separate approval, and nothing is dropped by the migration or the converter. Conversion is dry-run by default and writes only with its approval flag after the report is approved | Essay records, Debate and historiography records, News and blog records, Evidence records, Search | A fresh database and a migrated one disagree on body format, search indexes JSON, or the only copy of the original text is lost |
| 8 | Migration 062 and `database/schema.sql` state the same picture shape in the same commit: the `pictures` registry keyed by the unique stored main path, with derivative paths, dimensions, canonical alt, caption and credit, the decorative flag, tags and the content hash indexed but not unique, plus the nullable thumbnail and alt columns `blog_thumbnail_alt`, `news_article_thumbnail_alt`, `essay_thumbnail`, `essay_thumbnail_alt`, `response_thumbnail`, `response_thumbnail_alt`, `historiography_thumbnail` and `historiography_thumbnail_alt` with no backfill. Nothing is dropped | Pictures, News and blog records, Essay records, Debate and historiography records | A fresh database and a migrated one accept different pictures, or a duplicate file fails the migration on production data |
| 9 | `api/scripts/check-rich-text.js`, run with `--check`, fails on a document body that does not validate, cites an unlinked source or identifier, or differs from its plain-text shadow. Guide test: `api/tests/check-rich-text.test.js` | Essay records, Sources, Search | A broken citation disappears from the public page, or search returns old words |
