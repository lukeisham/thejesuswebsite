# Search

Finds published content of every type from one query, so that visitors and AI agents reach a record without knowing where it lives.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `q`, `type`, `limit` in `req.query` | `route` | Visitors and AI agents |
| `evidence_fts`, `responses_fts`, `context_essays_fts`, `blog_posts_fts`, `news_articles_fts`, `resources_fts` | `table` | Database |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/search.js` | `export` | API wiring |
| `GET /search` | `route` | Public data access, MCP server |
| `.filter-chip`, `.filter-chip--active` | `class` | Public search page, Evidence and challenge pages, Evidence records, Debate and historiography records, Timeline |
| `.filter-bar`, `.filter-bar__chips`, `.filter-bar__toggle`, `.filter-bar__toggle-label` | `class` | Evidence records, Debate and historiography records |
| `.scroll-sentinel` | `class` | Evidence and challenge pages, Essay and response pages, News and blog pages, Historiography pages, About and resources pages, Wikipedia list |
| `.search-input`, `.search-results`, `.search-result-row` | `class` | Public search page |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `rateLimit`, `ERRORS`, `sendError` | `export` | Server core |
| `frontend/assets/js/search.js` | `export` | Public search page |
| `evidence` | `table` | Evidence records |
| `context_essays` | `table` | Essay records |
| `responses` | `table` | Debate and historiography records |
| `blog_posts`, `news_articles` | `table` | News and blog records |
| `resources` | `table` | Resource records |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-search.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each index in `SEARCHABLE` is a virtual table in `database/schema.sql` with an insert, a delete and an update trigger | Database | A new or edited record does not show in search, or shows its old text |
| 2 | Each result has `id`, `slug`, `title`, `result_type`, `snippet` and `thumbnail`. The snippet marks matches with `<mark>` and does not escape the stored text, so a page shows it only through `renderSnippet` | Public search page, MCP server | A result row shows no title, no picture or a broken link |
| 3 | The stylesheets of this module define each class that its Exposes table lists | The pages in the Used by cells | A filter row or a result list shows with no layout |
