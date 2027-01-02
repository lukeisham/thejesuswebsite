# Document records

Gives each witness, apologetic work and world event its own record and page, so that a reader can cite one item and follow where it came from.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Record fields (a world event also takes `map_lat`, `map_lng`, `map_radius_km`, `encyclopedia_url` and `category`), `identifier`, `identifier_ids` and `mla_source_ids` in a `req` body | `route` | Signed-in admin |
| `page` and `limit` in `req.query` | `route` | Visitors and AI agents |
| Save, publish and delete buttons | `user action` | Admin on the record pages |
| Rows of each record type's `_identifiers` and `_mla_sources` link tables: the links of each record | `table` | The database |
| `slug` and `text` in the address of the text page | `snapshot` | Browser address bar |
| The slug in the page address | `snapshot` | Browser address bar |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/witnesses.js`, `api/routes/apologetics.js`, `api/routes/world-events.js` | `export` | API wiring |
| `GET /witnesses/admin`, `GET /apologetics/admin`, `GET /world-events/admin` | `route` | Collections |
| `GET /witnesses/:slug`, `GET /apologetics/:slug`, `GET /world-events/:slug` | `route` | Public data access, MCP server |
| `GET /witnesses/:slug/texts/:kind` | `route` | Public data access |
| `witnessModel`, `apologeticModel`, `worldEventModel`, `update` | `export` | Publishing, Timeline-data records |
| `createRecordModel`, `createRecordRouter` | `export` | Timeline-data records |
| `RECORD_TYPES`, `getPublishedByRecord`, `identifierNumbers` | `export` | Resource records |
| `witnesses`, `apologetics`, `world_events` | `table` | Diagram pictures, Collections, Publishing, Resource records, Footnote notes, Content index |
| `IDENTIFIER_KINDS` | `export` | Resource records, Content index |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement`, `validateSlug`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `numberSql`, `readNumber`, `saveNumber` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange`, `isAllowedUrl`, `isIdArray`, `validateBodyField`, `applyRichTextFields` | `export` | Server core |
| `witness_counters`, `witness_identifiers`, `witness_mla_sources`, `record_counters`, `apologetic_identifiers`, `apologetic_mla_sources`, `world_event_identifiers`, `world_event_mla_sources`, `witness_texts` | `table` | Database |
| `pictures` | `table` | Pictures |
| `identifiers` | `table` | Resource records |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `Admin`, `Admin.api`, `Admin.publishItem`, `Admin.unpublishItem`, `Admin.statusBadge`, `AdminLayout` | `global` | Admin shell |
| `AdminEditorUtils`, `AdminEditorUtils.validate`, `AdminEditorUtils.wireAutoSlug`, `AdminEditorUtils.mountMlaPanel`, `AdminEditorUtils.mountFigureCaptionsPanel`, `AdminFormBuilder`, `AdminEditorScaffold`, `AdminShortcodeHelp` | `global` | Admin editor parts |
| `AdminImagePicker`, `AdminImagePicker.mount` | `global` | Admin components |
| `AdminPictureLibrary`, `AdminInsertImage` | `global` | Pictures |
| `AdminMlaSources` | `global` | Sources |
| `getWitnessBySlug`, `getApologeticBySlug`, `getWorldEventBySlug`, `getTimelineDataBySlug`, `getWitnessText` | `export` | Public data access |
| `plainText` | `export` | Essay records |
| `getSegment`, `getParams` | `export` | Public routing |
| `mountGlobe` | `export` | Event globe |
| `safeHref`, `showToast`, `renderCredit` | `export` | Public DOM helpers |
| `bodyFromRecord`, `renderRichText`, `hydrateRichTextVideos`, `renderFootnoteSection`, `formatMlaCitation`, `renderCreatedEditedLine`, `registryHref` | `export` | Public text helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-document-records.test.js` covers rows 1 to 11, 13 and 15, and the route check of row 12, by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each model lets `update` write `published_draft`, and `api/routes/publish.js` maps each record type to its model | Publishing | The publish button reports success and the record keeps its old state |
| 2 | The public reads return only records with `published_draft` 1 | Visitors and AI agents | Drafts are read by anyone |
| 3 | Each witness, apologetics and world events list in `api/models/resource.model.js` holds the published records of one type, links each to its page under `/resources/`, and takes no manual row | Resource records | The list is empty, or holds a second copy of a record |
| 4 | Each `[slug].html` record template has every element id that `record-detail.js` looks up | Publishing, which writes each public page from that template | A part of the page stays empty or hidden |
| 5 | The witness types `internal` and `external` are the same in `database/schema.sql`, `api/models/witness.model.js` and `admin/assets/js/admin-record-kinds.js`. The types `apologetics` and `world-events` are the same in `api/lib/record-types.js`, the `record_counters` CHECK, `admin-record-kinds.js` and `record-detail.js` | The database, the admin | A save is refused, or a record has no list |
| 6 | A record page shows `image_credit`, and a list thumbnail links to that page | Pictures, Resource records | A photo is published without the credit that its licence requires |
| 7 | Each record has a hidden code, set once from its counter table. No route changes it, no public read or page shows it, and a deleted number is not used again | The database, Visitors and AI agents | An internal number is shown to readers |
| 8 | No two apologetic records share an ISBN, in its ISBN-10 or ISBN-13 form. The shared `identifiers` table may hold one ISBN many times, so the apologetic model checks inside the save, with the 13-digit form of `api/lib/isbn.js` | The database | One book is recorded twice |
| 9 | The admin's one "Unique identifier" field is a kind and a number. It is saved in the matching column of an `identifiers` row, linked to the record (a Pleiades number links to `pleiades.stoa.org`). The kinds in `admin-record-kinds.js` equal `IDENTIFIER_KINDS` in `api/lib/record-identifiers.js` | Resource records | A kind cannot be saved, or one book is recorded twice |
| 10 | A hosted witness text is public only while its witness is published | Visitors and AI agents | A draft's text is read by anyone |
| 11 | The text kinds `passage` and `full` are the same in `database/schema.sql`, `api/models/witness-text.model.js`, `admin/assets/js/admin-witness-texts.js` and `frontend/assets/js/witness-text.js` | The database, the admin | A text saves but has no editor, or its page shows not found |
| 12 | A hosted text always has a source and a formatting statement, and the text page shows both above the text | Visitors and AI agents | A copied text is published with no attribution |
| 13 | `frontend/resources/witness-text.html` has every element id that `witness-text.js` looks up | Document records' own page | A part of the page stays empty |
| 14 | A world event page shows a globe only when it has both `map_lat` and `map_lng` | Event globe | A globe points at the wrong place, or an empty square shows |
| 15 | `map_lat`, `map_lng`, `map_radius_km` and `encyclopedia_url` have the same names in `database/schema.sql`, `api/models/world-event.model.js`, `api/routes/world-events.js`, `admin-record-kinds.js` and `record-detail.js` | The database, the admin | A save drops a value, or the page ignores it |
| 16 | The world event categories are the same in `database/schema.sql`, `api/routes/world-events.js`, `admin-record-kinds.js` and `frontend/assets/js/list-search.js` | Database, Resource records | A save fails, or a choice in the list matches nothing |
