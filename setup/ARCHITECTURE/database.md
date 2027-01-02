# Database

Holds the shape of every stored record, so that a new database and a migrated one accept the same data.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `database/schema.sql`, `database/migrations/` | `service` | Deploy and server |
| `pendingMigrations`, `applyMigration`, `prepareDatabase` | `export` | Deploy and server |
| `admin_sessions` | `table` | Server core, Sign-in |
| `agent_network` | `table` | Server core |
| `collection_pages`, `credentials`, `editor_invites`, `analytics`, `schema_migrations`, `record_saves`, `evidence_mla_sources`, `challenge_mla_sources`, `response_mla_sources`, `context_essay_mla_sources`, `blog_post_mla_sources`, `historiography_mla_sources`, `evidence_links_evidence`, `evidence_links_context`, `response_links_evidence`, `response_links_context`, `context_essay_links_evidence`, `context_essay_links_context`, `blog_post_links_evidence`, `blog_post_links_context`, `historiography_links_evidence`, `historiography_links_context`, `apologetic_mla_sources`, `world_event_mla_sources`, `evidence_identifiers`, `challenge_identifiers`, `response_identifiers`, `context_essay_identifiers`, `blog_post_identifiers`, `historiography_identifiers`, `response_breakouts`, `essay_breakouts`, `blog_breakouts`, `historiography_breakouts`, `essay_footnotes`, `response_footnotes`, `historiography_footnotes`, `collection_evidence`, `evidence_fts`, `responses_fts`, `context_essays_fts`, `blog_posts_fts`, `news_articles_fts`, `resources_fts`, `site_identifiers`, `witness_counters`, `witness_identifiers`, `witness_mla_sources`, `witness_texts`, `collection_witnesses`, `witnesses_fts`, `record_counters`, `apologetic_identifiers`, `world_event_identifiers`, `collection_apologetics`, `collection_world_events`, `apologetics_fts`, `world_events_fts`, `archaeological_sites_fts`, `timeline_data_counters`, `timeline_data_mla_sources`, `timeline_data_identifiers`, `timeline_data_fts` | `table` | Analytics, Arbor, Archaeological sites, Collections, Content index, Credentials, Debate and historiography records, Deploy and server, Essay records, Evidence records, Maps, News and blog records, Pictures, Publishing, Resource records, Save records, Search, Site settings, Sources, Wikipedia list, Document records, Timeline-data records |
| `mmdd_subfields`, `mmdd_nodes`, `mmdd_links`, `mmdd_artwork`, `mmdd_settings` | `table` | Deploy and server |
| `schemaDrift` | `export` | Deploy and server |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `normalizeTechnicalName` | `export` | Resource records |
| `validateDocument`, `plainText`, `emptyDocument`, `findBrokenAtomics` | `export` | Essay records |
| `SOURCES` | `export` | Footnote notes |
| `db` | `export` | Configuration |
| `evidence` | `table` | Evidence records |
| `timeline_data` | `table` | Timeline-data records |
| `DB_PATH`, or the file `thejesuswebsite.db` when it is not set, which `api/scripts/check-rich-text.js` opens read-only and `api/scripts/rebuild-plain-text.js` opens for writing only with `--apply` | `snapshot` | Configuration |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-database.test.js` covers rows 1 to 3, 5, 6, 8, 10 and 11. It reads the files as text, and runs the SQL for rows 1, 3 and 11. `api/tests/migrations.test.js` covers row 12. Row 7 is covered by `api/tests/guide-admin-editor-parts.test.js`. Row 4 is checked for single lists by the guides of the modules that hold them. Each module that stores a table states its own column rules.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `prepareDatabase` in `api/lib/migrations.js` builds a new database from `schema.sql` and records every migration as applied without running it. Each row that a migration inserts, and each value that a migration changes in such a row, must also reach a new database | Deploy and server | A new server lacks rows that the live one has, or serves old map images |
| 2 | `SKIPPED_PREFIXES` in `api/lib/migrations.js` leaves out the migrations whose names start with `001_` and `005_`, and no others | Deploy and server | A change put into one of those files never reaches the live database |
| 3 | Each table that has `published_draft` limits it to 0 or 1 and starts at 0 | Every model | A new record is public before the admin approves it |
| 4 | An allowed value list (categories, eras, timeline periods) is a `CHECK` in `database/schema.sql`, and the public and admin lists follow it. A new value needs a migration first | Every module with a value list | A value that one side lists and the other does not cannot be chosen or saved |
| 5 | The `abstract` columns and the footnote tables are in no `*_fts` table | Essay records, Debate and historiography records | A changed search trigger leaves results stale, or the next write fails with `SQLITE_CORRUPT_VTAB` |
| 6 | `identifiers` carries `manuscript_date_display`, `manuscript_date_start_year`, `manuscript_date_end_year`, `manuscript_description` and `manuscript_number_key`, with CHECKs that years are never 0, lie between -3000 and 2100, start is not after end, and display date and start year are present together or both absent. A partial unique index on `manuscript_number_key` refuses a duplicate technical name. `identifier_links` holds ordered labelled webpage links per identifier. A partial index matches the chronological manuscript order: published, undated last, start year, end year, id. Migration 059 and `database/schema.sql` state the same columns, CHECKs, table and indexes in the same commit, and the migration copies each manuscript identifier's `http:`/`https:` `external_url` into `identifier_links` labelled `Webpage` only where no identical link exists, so re-running adds nothing. Nothing is dropped | Resource records | A fresh database and a migrated one accept different manuscripts, or a duplicate technical name slips in |
| 7 | Migration 067 and `database/schema.sql` state the same rich-text columns in the same commit: a plain-text shadow beside essay, response and historiography bodies, blog body, challenge body and summary, evidence description and collections description, and no format marker beside any body. The four body full-text indexes sit over the shadows with triggers watching the exact shadow columns; challenges and historiography stay unindexed | Essay records, Debate and historiography records, News and blog records, Evidence records, Search | A fresh database and a migrated one disagree on the body columns, or search indexes document JSON |
| 8 | Migration 062 and `database/schema.sql` state the same picture shape in the same commit: the `pictures` registry keyed by the unique stored main path, with derivative paths, dimensions, canonical alt, caption and credit, the decorative flag, tags and the content hash indexed but not unique, plus the nullable thumbnail and alt columns `blog_thumbnail_alt`, `news_article_thumbnail_alt`, `essay_thumbnail`, `essay_thumbnail_alt`, `response_thumbnail`, `response_thumbnail_alt`, `historiography_thumbnail` and `historiography_thumbnail_alt` with no backfill. Nothing is dropped | Pictures, News and blog records, Essay records, Debate and historiography records | A fresh database and a migrated one accept different pictures, or a duplicate file fails the migration on production data |
| 9 | `api/scripts/check-rich-text.js`, run with `--check`, fails on a document body that does not validate, cites an unlinked source or identifier, or differs from its plain-text shadow. Guide test: `api/tests/check-rich-text.test.js` | Essay records, Sources, Search | A broken citation disappears from the public page, or search returns old words |
| 10 | No two files in `database/migrations/` share a number, apart from the two files numbered 008. `.githooks/pre-commit` refuses a commit that adds a pair | Deploy and server | Two migrations apply in an unclear order |
| 11 | A new database from `schema.sql` and an upgraded one have the same tables, columns, checks, keys, indexes and triggers. `api/tests/fixtures/baseline-schema.sql` is the frozen structure that the migrations upgrade from. Column order can differ. `api/scripts/check-schema.js` makes the same comparison for any database file, such as the server's or a copy of it | Deploy and server | A query works on a new database and fails on the live one |
| 12 | `applyMigration` runs a migration and writes its `schema_migrations` row in one transaction, so both land or neither does. It leaves out the `BEGIN` and `COMMIT` of the file, and sets the file's first `PRAGMA foreign_keys` before the transaction, because SQLite ignores that setting inside one. Without the setting, foreign keys are off | Deploy and server | A half-applied file fails on every later deploy, or a rebuild of a table deletes the rows that point to it |
| 13 | `api/scripts/rebuild-plain-text.js` rewrites each stale plain-text shadow of the fields that `check-rich-text.js` lists, only with `--apply`, and keeps `updated_at`. Run it after a change to what `plainText` returns. Guide test: `api/tests/rebuild-plain-text.test.js` | Essay records, Search | Search, excerpts and page descriptions keep the old words until each record is saved again |
