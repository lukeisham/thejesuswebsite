# Collections

Groups evidence records under one title, so that the admin can present related evidence together.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `slug`, `title`, `description`, `published_draft` in a `req` body | `route` | Signed-in admin |
| `evidence_id`, `sort_order` and `items` in a `req` body | `route` | Signed-in admin |
| `page` and `limit` in `req.query` | `route` | Visitors and AI agents |
| Create, edit, publish and delete buttons | `user action` | Admin on the collections page |
| The evidence pop-up: add, remove, drag to reorder and Save | `user action` | Admin on the collections page |
| Rows of `collection_evidence`: the evidence of each collection and its order | `table` | The database |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/collections.js` | `export` | API wiring |
| `collectionModel`, `update` | `export` | Publishing |
| `collections` | `table` | Content index |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams` | `export` | Server core |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorUtils.wireAutoSlug` | `global` | Admin editor parts |
| `Admin`, `Admin.api`, `Admin.publishItem`, `Admin.unpublishItem`, `Admin.statusBadge`, `AdminLayout` | `global` | Admin shell |
| `AdminRanking`, `AdminRanking.init` | `global` | Admin ranking |
| `GET /evidence/admin` | `route` | Evidence records |
| `evidence` | `table` | Evidence records |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-collections.test.js` covers rows 1 to 6 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The model lets `update` write `published_draft`, and `api/routes/publish.js` maps `collections` to this model | Publishing | The publish button reports success and the collection keeps its old state |
| 2 | The `collections` table keeps the columns `id`, `slug`, `title`, `published_draft` and `updated_at`, and the content list names the table | Content index | Collections vanish from the dashboard list, or the list fails |
| 3 | The public read by slug returns a linked evidence record only when its `published_draft` is 1 | Evidence records | Visitors and AI agents read draft evidence |
| 4 | The public list counts in `evidence_count` only linked evidence with `published_draft` 1 | Evidence records | Visitors and AI agents see evidence counts that include drafts |
| 5 | The rows of the evidence pop-up set `dataset.id` and the classes `draggable-row` and `drag-handle`, which `AdminRanking` reads and the resource list stylesheet styles | Admin ranking, Resource records | A row cannot be dragged, or Save sends the wrong order |
| 6 | `getAllPublished` in `api/models/collection.model.js` calls `pagedOrBoundedList()` from `api/models/model-helpers.js`, so a bare `GET /collections` (no `page` or `limit`) returns the newest 100 rows as a flat array | Visitors and AI agents | A bare request dumps every published collection |
