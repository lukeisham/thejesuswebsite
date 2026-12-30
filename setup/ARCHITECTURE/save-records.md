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
| `evidence` | `table` | Evidence records |
| `challenges`, `responses`, `historiography` | `table` | Debate and historiography records |
| `context_essays` | `table` | Essay records |
| `blog_posts`, `news_articles` | `table` | News and blog records |
| `wikipedia_articles` | `table` | Wikipedia list |
| `collections` | `table` | Collections |
| `identifiers`, `resources` | `table` | Resource records |
| `mla_sources` | `table` | Sources |
| `maps`, `place_pins` | `table` | Maps |
| `map_labels` | `table` | Map labels |
| `arbor_edges`, `arbor_nodes` | `table` | Arbor |
| `site_settings` | `table` | Site settings |
| `pictures` | `table` | Pictures |
| `footnote_notes` | `table` | Footnote notes |

## 4. Cross-module behaviour

`api/tests/record-saves.test.js` covers rows 1, 2, 5, 6 and 7. `api/tests/guide-save-records.test.js` covers row 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each content write route has a rule in `api/services/record-saves.js`, and each recorded type has a table and title in `api/models/record-save.model.js`. A reorder is not recorded | The record modules | A save by a new route or type never shows in the list |
| 2 | A create answers with the `id` of the new record | The record modules | The creator is not recorded, and only the server log says so |
| 3 | Sign-in names are only in `record_saves`, never in a content table | The record modules | A public read can return the name of an editor |
| 4 | Manuscripts writes record creator and last saver like identifiers: `manuscripts` is in the `CONTENT_TYPES` rules of `api/services/record-saves.js` (create, update, delete and publish-adjacent writes) and has a type entry in `api/models/record-save.model.js` reading the `identifiers` table, so a manuscript save shows in the list under its common or technical name | Resource records | A manuscript edit is never traced to a person |
| 5 | Picture writes record creator and last saver like every other content write: The upload, picture update and picture delete routes have `pictures` rules in `api/services/record-saves.js`, and the type entry in `api/models/record-save.model.js` reads the `pictures` table, so an upload, a metadata edit and a delete each show in the list | Pictures | A picture change is never traced to a person |
| 6 | `footnote_notes` can give a deleted id to a new note, so its type entry in `api/models/record-save.model.js` sets `reusesIds`, and the create of a note answers with a top-level `id` | Footnote notes | A new note shows the creator of a deleted one, or has none |
| 7 | Saving or deleting a hosted witness text is recorded as a save of its witness | Document records | A change to a text is never traced to a person |
