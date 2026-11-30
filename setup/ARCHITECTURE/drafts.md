# Drafts

Lists every record that waits for publication, so that the admin can see unfinished work in one place.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `req` for `GET /drafts` and `GET /drafts/counts` | `route` | Signed-in admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/drafts.js` | `export` | API wiring |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `requireAuth`, `ERRORS`, `sendError` | `export` | Server core |
| `evidence` | `table` | Evidence records |
| `context_essays` | `table` | Essay records |
| `responses`, `historiography`, `challenges` | `table` | Debate and historiography records |
| `blog_posts`, `news_articles` | `table` | News and blog records |
| `wikipedia_articles` | `table` | Wikipedia list |
| `collections` | `table` | Collections |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-drafts.test.js` covers row 1 by text scan. No page calls the two routes.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `DRAFTABLE` names each table of `database/schema.sql` that has a `published_draft` column, except `resources`, `identifiers` and `mla_sources` | Database, every record module | Drafts of one content type never show in the list or in its count |
