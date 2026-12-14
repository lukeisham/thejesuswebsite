# Save records

Shows the people who edit the site who made and last changed each record, so that a change can be traced to a person.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The method and address of each successful write, and the `id` in the response to a create | `route` | API wiring |
| `settings:ready` | `user action` | Site settings |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/services/record-saves.js` | `export` | API wiring |
| `api/routes/record-saves.js` | `export` | API wiring |
| `admin/assets/js/admin-recent-saves.js` | `export` | Site settings |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `requireAuth`, `ERRORS`, `sendError` | `export` | Server core |
| `record_saves` | `table` | Database |
| `Admin`, `Admin.api` | `global` | Admin shell |
| `evidence`, `challenges`, `responses`, `context_essays`, `blog_posts`, `historiography`, `news_articles`, `wikipedia_articles`, `collections`, `identifiers`, `mla_sources`, `resources`, `maps`, `map_pins`, `arbor_edges`, `arbor_nodes`, `site_settings` | `table` | Database |

## 4. Cross-module behaviour

`api/tests/record-saves.test.js` covers rows 1 and 2.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each content write route has a rule in `api/services/record-saves.js`, and each recorded type has a table and title in `api/models/record-save.model.js`. A reorder is not recorded | The record modules | A save by a new route or type never shows in the list |
| 2 | A create answers with the `id` of the new record | The record modules | The creator is not recorded, and only the server log says so |
| 3 | Sign-in names are only in `record_saves`, never in a content table | The record modules | A public read can return the name of an editor |
