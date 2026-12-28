# Collections

Gathers records under one title or question, in the admin or on a hand-written page, so that a visitor meets related evidence together.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `slug`, `title`, `description`, `kind`, `published_draft` in a `req` body | `route` | Signed-in admin |
| `evidence_id`, `witness_id`, `apologetic_id`, `world_event_id`, `sort_order` and `items` in a `req` body | `route` | Signed-in admin |
| `page` and `limit` in `req.query` | `route` | Visitors and AI agents |
| Create, edit, publish and delete buttons | `user action` | Admin on the collections page |
| The evidence and record pop-ups: add, remove, drag to reorder and Save | `user action` | Admin on the collections page |
| Rows of `collection_evidence`, `collection_witnesses`, `collection_apologetics` and `collection_world_events`: the records of each collection and their order | `table` | The database |
| The slug in the page address | `snapshot` | Browser address bar |
| Collection fields `title`, `description`, `evidence`, `witnesses`, `apologetics` and `world_events` | `service` | Public data access |
| Rows of the `ot-predictions` and `people` lists: `resource_title`, `resource_url`, `resource_description`, `primary_verse` and `secondary_verse` | `service` | Public data access |
| The `retry-load`, `previous-slide` and `next-slide` buttons | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/collections.js` | `export` | API wiring |
| `GET /collections`, `GET /collections/:slug` | `route` | Public data access, MCP server |
| `collectionModel`, `update` | `export` | Publishing |
| `collections` | `table` | Content index, Publishing, Save records |
| `buildSlideDeck` | `export` | Publishing |
| `HAND_WRITTEN_PAGES` | `export` | Publishing |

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
| `GET /witnesses/admin`, `GET /apologetics/admin`, `GET /world-events/admin` | `route` | Document records |
| `witnesses`, `apologetics`, `world_events` | `table` | Document records |
| `collection_witnesses`, `collection_apologetics`, `collection_world_events` | `table` | Database |
| `getCollectionBySlug`, `getCollections`, `getResources` | `export` | Public data access |
| `bookOf`, `isNamed` | `export` | About and resources pages |
| `getSegment` | `export` | Public routing |
| `renderRichText` | `export` | Public text helpers |
| `applyRichTextFields`, `validateBodyField` | `export` | Essay records |
| `sendRichTextError` | `export` | Server core |
| `AdminFormBuilder` | `global` | Admin editor parts |
| `AdminInsertImage`, `AdminPictureLibrary` | `global` | Pictures |
| `html`, `raw`, `safeJoin`, `renderCard`, `requireNode`, `safeHref`, `showToast` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `renderExcerpt`, `renderCreatedEditedLine`, `linkVerseReferences`, `esvPassageUrl` | `export` | Public text helpers |
| `escapeHTML` | `export` | Public DOM helpers |
| `embedVideos`, `frontend/assets/css/components/video-embed.css` | `export` | Video embed |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-collections.test.js` covers rows 1 to 13, 15 and 16 by text scan. `frontend/tests/collection-items.test.js` covers row 14.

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
| 10 | The public read by slug returns a linked witness, apologetic record or world event only when its `published_draft` is 1 | Document records | Visitors and AI agents read draft witnesses |
| 11 | Each hand-written page in `frontend/collections/` has its name in `reservedSlugs` of `collections` in `api/config/content-pages.js`, and a `!` line in `.gitignore` | Publishing | An admin collection overwrites the page, or the page never reaches the server |
| 12 | Each hand-written page in `frontend/collections/` has a card on the contents page `frontend/collections/index.html` and an entry in `SECTION_PAGES` in `api/scripts/generate-sitemap.js` | Publishing | Visitors and search engines cannot find the collection |
| 13 | Each hand-written page has every element id that its script and `frontend/assets/js/collection-list-page.js` look up | Public DOM helpers | A part of the page stays empty or hidden, with at most a console warning |
| 14 | The people page keeps the named people whose `primary_verse` is in a Gospel, less the record addresses in `NOT_CONTEMPORARIES` in `frontend/assets/js/collection-items.js` | Evidence records | Jesus himself, or an unnamed or earlier figure, shows as a contemporary of Jesus |
| 15 | `frontend/collections/rembrandt.html` holds the one list of the Rembrandt slides. `frontend/collections/rembrandt.pptx` holds the same titles, links and pictures in the same order. `buildSlideDeck` in `api/services/slide-deck.js` makes it from the page on each admin save and deploy; after a change to the slides in the code, `setup/scripts/build-rembrandt-deck.js` remakes the committed copy. The page and its contents card state the number of slides | Visitors, Publishing | The downloaded slides differ from the page, or the stated number is wrong |
| 16 | Each hand-written page in `frontend/collections/` has a row in `admin/assets/js/admin-hand-written-pages.js`, with the admin page that edits its content, or `null` when the content is in the page | Resource records | The admin cannot see the collection, or its link to the editor leads nowhere |
