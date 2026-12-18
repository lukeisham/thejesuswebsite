# Resource records

Holds the curated reading lists and the reference numbers of sources and objects, so that the admin maintains each entry in one place.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Resource and identifier fields in a `req` body, such as `list_key`, `item_type`, `in_holding_pen` and `external_url` | `route` | Signed-in admin |
| The `list_key`, `page` and `limit` query values | `route` | Visitor and AI agents |
| The add, paste, publish-all, move, drag, delete and save controls of the resource and identifier pages | `user action` | Admin |
| The id, title, slug and publish state of an evidence record, with its list keys | `export` | Evidence records |
| The list checkboxes of the evidence pages | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/resources.js`, `api/routes/identifiers.js` | `export` | API wiring |
| `GET /resources` | `route` | Public data access |
| `identifiersModel`, `resourceModel` | `export` | Publishing |
| `VALID_LIST_KEYS`, `getListKeysForEvidence`, `setEvidenceLists` | `export` | Evidence records |
| `resource-lists-field` | `element` | Evidence records |
| `resources` | `table` | Content index, Search |
| `identifiers` | `table` | Database access |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `evidence` | `table` | Evidence records |
| `pickWritable`, `runUpdate`, `paginate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange` | `export` | Server core |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |
| `AdminRanking` | `global` | Admin ranking |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-resource-records.test.js` covers rows 1 to 3 and 5 by text scan. The behaviour of a linked row is tested in `api/tests/resource.model.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each admin copy of the list keys equals the `list_key` CHECK: `admin-resources-topic.js` (keys and labels), `admin-resources-pen.js` (labels), `admin/assets/js/admin-resource-lists-field.js` (labels) and `admin/resources/index.html` | Database | A list cannot be chosen, shows a raw key, or a save is refused |
| 2 | `IDENTIFIER_COLUMNS` in `api/models/relations/junctions.js` equals `ALL_COLUMNS` in `api/models/identifiers.model.js` | Database access | A public record lacks an identifier field that the admin page shows |
| 3 | A row with an `evidence_id` takes its title, URL and publish state from that record, by the `resources_evidence_sync` trigger, and holds one place in each list. `api/routes/publish.js` refuses to publish or unpublish it. `database/schema.sql` and its migration state the same trigger and index. A later migration that rebuilds `evidence` creates the trigger again | Database, Evidence records | A list shows an old title or a dead link, or shows an unpublished record |
| 4 | A bare `GET /identifiers` returns at most `MAX_PAGE_LIMIT` rows, newest first. A caller that needs more sends `page` and `limit` | Database access, `frontend/llms.txt` | An outside reader takes the first 100 numbers as the whole list |
| 5 | Each `data-id` of a resource row is a number, also before the first save | Admin ranking | A drag puts unsaved rows in the wrong order |
