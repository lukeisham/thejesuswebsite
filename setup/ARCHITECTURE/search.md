# Search

Finds published content of every type from one query, so that visitors and AI agents reach a record without knowing where it lives.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `q`, `type`, `limit`, `mode`, `gospel_category`, `map_location`, `timeline_era` in `req.query` | `route` | Visitors and AI agents |
| `evidence_fts`, `responses_fts`, `context_essays_fts`, `blog_posts_fts`, `news_articles_fts`, `resources_fts`, `witnesses_fts`, `apologetics_fts`, `world_events_fts`, `archaeological_sites_fts` | `table` | Database |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/search.js` | `export` | API wiring |
| `GET /search` | `route` | Public data access, MCP server |
| `.filter-chip`, `.filter-chip--active` | `class` | Public search page, Evidence and challenge pages, Evidence records, Debate and historiography records, Timeline |
| `.search-input`, `.search-results`, `.search-result-row` | `class` | Public search page |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `rateLimit`, `ERRORS`, `sendError`, `words`, `typoDistance` | `export` | Server core |
| `frontend/assets/js/search.js` | `export` | Public search page |
| `evidence` | `table` | Evidence records |
| `context_essays` | `table` | Essay records |
| `responses` | `table` | Debate and historiography records |
| `blog_posts`, `news_articles` | `table` | News and blog records |
| `resources` | `table` | Resource records |
| `pictures` | `table` | Pictures |
| `archaeological_sites` | `table` | Archaeological sites |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-search.test.js` covers rows 1 to 3 and 5 by text scan, and in row 4 the index and filter chip of each record type. The snippets of row 4 are covered by `api/tests/guide-public-text-helpers.test.js`, and row 6 by `api/tests/search.model.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each index in `SEARCHABLE` is a virtual table in `database/schema.sql` with an insert, a delete and an update trigger | Database | A new or edited record does not show in search, or shows its old text |
| 2 | Each result has `id`, `slug`, `title`, `result_type`, `snippet` and `thumbnail`, the registry thumbnail derivative where the record picture is registered, else the stored path. The snippet marks matches with `<mark>` and does not escape the stored text, so a page shows it only through `renderSnippet` | Public search page, MCP server | A result row shows no title, no picture or a broken link |
| 3 | The stylesheets of this module define each class that its Exposes table lists | The pages in the Used by cells | A filter row or a result list shows with no layout |
| 4 | Snippets and the full-text indexes read the plain-text shadow (`description_plain`, `response_content_plain`, `essay_content_plain`, `blog_content_plain`, and the witness, apologetic and world event `description_plain`, and the site `description`, which is plain text), never the stored body, so no document JSON reaches a snippet and the match marking is unchanged. The indexed types are: evidence, responses, essays, blog, news, resources, sites, witnesses, apologetics and world events, with challenges and historiography still unindexed, and results stay published-only | Database, Essay records, Evidence records, News and blog records | A snippet shows document JSON keys, or a type gains or loses search without a decision |
| 5 | The `mode` value `fuzzy` is the one value that turns fuzzy matching on. Any other value, or none, matches as typed. Fuzzy results list the rows that match as typed first | Public data access, Public search page, MCP server | The Fuzzy toggle has no effect, or an AI agent gets loose matches it did not ask for |
| 6 | A `gospel_category`, `map_location` or `timeline_era` value leaves evidence results only, because no other type has those fields | Public search page | A filtered search lists records that do not match the filter |
