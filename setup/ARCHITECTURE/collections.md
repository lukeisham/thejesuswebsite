# Collections

Arranges the website's existing records in bespoke ways, each around one question, so that a visitor meets related evidence together.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `slug`, `title`, `summary`, `description`, `kind`, `items`, `published_draft` in a `req` body | `route` | Signed-in admin |
| `page` and `limit` in `req.query` | `route` | Visitors and AI agents |
| Create, edit, add, move, remove, publish and delete controls | `user action` | Admin on the collections pages |
| The collection id in the editor's address | `snapshot` | Browser address bar |
| The slug in the page address | `snapshot` | Browser address bar |
| Collection fields `title`, `description`, `kind` and `items` | `service` | Public data access |
| Rows of a resource list: `item_type`, `resource_title`, `resource_url`, `resource_description`, `primary_verse` and `secondary_verse` | `service` | Public data access |
| The `previous-slide` and `next-slide` buttons | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/collections.js` | `export` | API wiring |
| `GET /collections`, `GET /collections/:slug` | `route` | Public data access, MCP server |
| `collectionModel`, `update` | `export` | Publishing |
| `collections` | `table` | Content index, Publishing, Save records, Pictures |
| `collection_items` | `table` | Pictures |
| `buildSlideDeck` | `export` | Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `plainText` | `export` | Essay records |
| `richTextPlainText` | `export` | Public text helpers |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange` | `export` | Server core |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorUtils.wireAutoSlug` | `global` | Admin editor parts |
| `Admin`, `Admin.api`, `Admin.publishItem`, `Admin.unpublishItem`, `Admin.statusBadge`, `AdminLayout` | `global` | Admin shell |
| `GET /evidence/admin` | `route` | Evidence records |
| `evidence` | `table` | Evidence records |
| `GET /witnesses/admin`, `GET /apologetics/admin`, `GET /world-events/admin` | `route` | Document records |
| `GET /blog-posts/admin` | `route` | News and blog records |
| `witnesses`, `apologetics`, `world_events` | `table` | Document records |
| `blog_posts` | `table` | News and blog records |
| `VALID_LIST_KEYS` | `export` | Resource records |
| `getCollectionBySlug`, `getCollections`, `getResources` | `export` | Public data access |
| `getSegment` | `export` | Public routing |
| `renderRichText` | `export` | Public text helpers |
| `applyRichTextFields`, `validateBodyField`, `validateDocument`, `parseDocument` | `export` | Essay records |
| `sendRichTextError` | `export` | Server core |
| `AdminFormBuilder` | `global` | Admin editor parts |
| `AdminInsertImage`, `AdminPictureLibrary` | `global` | Pictures |
| `html`, `raw`, `safeJoin`, `renderCard`, `requireNode`, `safeHref`, `showToast` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `renderExcerpt`, `renderCreatedEditedLine`, `linkVerseReferences`, `esvPassageUrl` | `export` | Public text helpers |
| `escapeHTML` | `export` | Public DOM helpers |
| `embedVideos`, `frontend/assets/css/components/video-embed.css` | `export` | Video embed |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-collections.test.js` covers rows 1 to 4, 6 to 9, 11 to 13 and 15 by text scan. `api/tests/collection-deck-writer.test.js` covers row 10.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The model lets `update` write `published_draft`, and `api/routes/publish.js` maps `collections` to this model | Publishing | The publish button reports success and the collection keeps its old state |
| 2 | The `collections` table keeps the columns `id`, `slug`, `title`, `published_draft` and `updated_at`, and the content list names the table | Content index | Collections vanish from the dashboard list, or the list fails |
| 3 | The public read by slug leaves out a record item whose record is not published, and takes the record link from a picture slide whose record is not published | Evidence records, Document records, News and blog records | Visitors and AI agents read drafts |
| 4 | The admin editor's `RECORD_TYPES` and `LIST_KEYS` equal the model's `RECORD_TYPES` and `VALID_LIST_KEYS`, and the `record_type` check in `database/schema.sql` names the same types | Database, Resource records | The admin cannot choose a type or list, or a save fails |
| 6 | `getAllPublished` in `api/models/collection.model.js` calls `pagedOrBoundedList()` from `api/models/model-helpers.js`, so a bare `GET /collections` (no `page` or `limit`) returns the newest 100 rows as a flat array | Visitors and AI agents | A bare request dumps every published collection |
| 7 | `frontend/collections/[slug].html` has every element id that `frontend/assets/js/collection-detail.js` looks up | Publishing, which writes each public page from that template | A part of the page stays empty or hidden, with at most a console warning |
| 8 | `frontend/assets/js/collection-detail.js` reads the slug from the path segment that follows the `urlPattern` of `collections`, with or without `.html` | Configuration | Every collection page reports that the collection is missing |
| 9 | The admin pages change a collection's state only through `Admin.publishItem` and `Admin.unpublishItem`, and no save sends `published_draft` | Publishing | The API refuses the save, or a state change leaves the page behind |
| 10 | A published slide show whose items are all picture slides has a PowerPoint file beside its page, and no other collection has one. `api/services/collection-deck-writer.js` writes it on each save and deploy, and the public page offers it under the same rule | Publishing, Visitors | The download button gives a missing or an old file |
| 11 | The contents page `frontend/collections/index.html` lists only what `GET /collections` returns | Publishing | A card leads to a page that is not there, or a new collection has no card |
| 12 | The public page replaces `{count}` in the introduction with the number of records of the first live list item, and the contents card never shows the token | Resource records | A visitor reads `{count}`, or a wrong number |
| 13 | `frontend/assets/js/collection-item-render.js` and `api/services/slide-deck.js` show the same words of a picture slide | Publishing | The download differs from the page |
| 15 | A slide that is not a picture slide carries the class `slide--text`, which `frontend/assets/css/pages/slides.css` styles | Visitors | A text slide shows as a squeezed picture slide |
