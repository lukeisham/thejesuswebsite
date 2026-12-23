# Collections

Groups evidence and witness records under one title, so that the admin can present related material together.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `slug`, `title`, `description`, `published_draft` in a `req` body | `route` | Signed-in admin |
| `evidence_id`, `witness_id`, `sort_order` and `items` in a `req` body | `route` | Signed-in admin |
| `page` and `limit` in `req.query` | `route` | Visitors and AI agents |
| Create, edit, publish and delete buttons | `user action` | Admin on the collections page |
| The evidence and witness pop-ups: add, remove, drag to reorder and Save | `user action` | Admin on the collections page |
| Rows of `collection_evidence` and `collection_witnesses`: the records of each collection and their order | `table` | The database |
| The slug in the page address | `snapshot` | Browser address bar |
| Collection fields `title`, `description`, `evidence` and `witnesses` | `service` | Public data access |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/collections.js` | `export` | API wiring |
| `GET /collections/:slug` | `route` | Public data access |
| `collectionModel`, `update` | `export` | Publishing |
| `collections` | `table` | Content index, Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange` | `export` | Server core |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorUtils.wireAutoSlug` | `global` | Admin editor parts |
| `Admin`, `Admin.api`, `Admin.publishItem`, `Admin.unpublishItem`, `Admin.statusBadge`, `AdminLayout` | `global` | Admin shell |
| `AdminRanking`, `AdminRanking.init` | `global` | Admin ranking |
| `GET /evidence/admin` | `route` | Evidence records |
| `evidence` | `table` | Evidence records |
| `GET /witnesses/admin` | `route` | Witnesses |
| `witnesses` | `table` | Database |
| `collection_witnesses` | `table` | Database |
| `getCollectionBySlug` | `export` | Public data access |
| `getSegment` | `export` | Public routing |
| `html`, `raw`, `safeJoin`, `requireNode`, `showToast` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `renderExcerpt`, `renderCreatedEditedLine`, `linkVerseReferences` | `export` | Public text helpers |
| `escapeHTML` | `export` | Public DOM helpers |
| `embedVideos`, `frontend/assets/css/components/video-embed.css` | `export` | Video embed |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-collections.test.js` covers rows 1 to 10 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The model lets `update` write `published_draft`, and `api/routes/publish.js` maps `collections` to this model | Publishing | The publish button reports success and the collection keeps its old state |
| 2 | The `collections` table keeps the columns `id`, `slug`, `title`, `published_draft` and `updated_at`, and the content list names the table | Content index | Collections vanish from the dashboard list, or the list fails |
| 3 | The public read by slug returns a linked evidence record only when its `published_draft` is 1 | Evidence records | Visitors and AI agents read draft evidence |
| 4 | The public list counts in `evidence_count` only linked evidence with `published_draft` 1 | Evidence records | Visitors and AI agents see evidence counts that include drafts |
| 5 | The rows of the evidence pop-up set `dataset.id` and the classes `draggable-row` and `drag-handle`, which `AdminRanking` reads and the resource list stylesheet styles | Admin ranking, Resource records | A row cannot be dragged, or Save sends the wrong order |
| 6 | `getAllPublished` in `api/models/collection.model.js` calls `pagedOrBoundedList()` from `api/models/model-helpers.js`, so a bare `GET /collections` (no `page` or `limit`) returns the newest 100 rows as a flat array | Visitors and AI agents | A bare request dumps every published collection |
| 7 | `frontend/collections/[slug].html` has every element id that `frontend/assets/js/collection-detail.js` looks up | Publishing, which writes each public page from that template | A part of the page stays empty or hidden, with at most a console warning |
| 8 | `frontend/assets/js/collection-detail.js` reads the slug from the path segment that follows the `urlPattern` of `collections` | Configuration | Every collection page reports that the collection is missing |
| 9 | `admin/collections/index.html` changes a collection's state only through `Admin.publishItem` and `Admin.unpublishItem`. Only a create sends `published_draft` | Publishing | The API refuses the save, or a state change leaves the page behind |
| 10 | The public read by slug returns a linked witness only when its `published_draft` is 1 | Witnesses | Visitors and AI agents read draft witnesses |
