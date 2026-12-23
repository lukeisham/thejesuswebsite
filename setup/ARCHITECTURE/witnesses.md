# Witnesses

Gives each witness document its own record, code and page, so that a reader can cite one text and follow where it came from.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Witness fields, `identifier_ids` and `mla_source_ids` in a `req` body | `route` | Signed-in admin |
| `page` and `limit` in `req.query` | `route` | Visitors and AI agents |
| Save, publish and delete buttons | `user action` | Admin on the witness pages |
| Rows of `witness_identifiers` and `witness_mla_sources`: the links of each witness | `table` | The database |
| The slug in the page address | `snapshot` | Browser address bar |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/witnesses.js` | `export` | API wiring |
| `GET /witnesses/admin` | `route` | Collections |
| `GET /witnesses/:slug` | `route` | Public data access, MCP server |
| `witnessModel`, `update` | `export` | Publishing |
| `witnesses` | `table` | Collections, Publishing, Resource records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement`, `validateSlug`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange`, `isAllowedUrl`, `isIdArray`, `validateBodyField`, `applyRichTextFields` | `export` | Server core |
| `witness_counters`, `witness_identifiers`, `witness_mla_sources` | `table` | Database |
| `pictures` | `table` | Pictures |
| `GET /identifiers/admin` | `route` | Resource records |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `Admin`, `Admin.api`, `Admin.publishItem`, `Admin.unpublishItem`, `Admin.statusBadge`, `AdminLayout` | `global` | Admin shell |
| `AdminEditorUtils`, `AdminEditorUtils.identifierName`, `AdminEditorUtils.validate`, `AdminEditorUtils.wireAutoSlug`, `AdminEditorUtils.mountMlaPanel`, `AdminEditorUtils.mountFigureCaptionsPanel`, `AdminFormBuilder`, `AdminEditorScaffold`, `AdminShortcodeHelp` | `global` | Admin editor parts |
| `AdminImagePicker`, `AdminImagePicker.mount` | `global` | Admin components |
| `AdminPictureLibrary`, `AdminInsertImage` | `global` | Pictures |
| `AdminMlaSources` | `global` | Sources |
| `getWitnessBySlug` | `export` | Public data access |
| `getSegment` | `export` | Public routing |
| `safeHref`, `showToast`, `renderCredit` | `export` | Public DOM helpers |
| `bodyFromRecord`, `renderRichText`, `hydrateRichTextVideos`, `renderFootnoteSection`, `formatMlaCitation`, `getIdentifierLabel`, `isManuscriptIdentifier`, `manuscriptEntryHref`, `renderCreatedEditedLine` | `export` | Public text helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-witnesses.test.js` covers rows 1 to 7 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The model lets `update` write `published_draft`, and `api/routes/publish.js` maps `witnesses` to this model | Publishing | The publish button reports success and the witness keeps its old state |
| 2 | The public reads return only witnesses with `published_draft` 1 | Visitors and AI agents | Drafts are read by anyone |
| 3 | Each witness list in `api/models/resource.model.js` holds the published witnesses of one type, links each to `/resources/witnesses/`, and takes no manual row | Resource records | The list is empty, or holds a second copy of a witness |
| 4 | `frontend/resources/witnesses/[slug].html` has every element id that `witness-detail.js` looks up | Publishing, which writes each public page from that template | A part of the page stays empty or hidden |
| 5 | The types `internal` and `external` are the same in `database/schema.sql`, `api/models/witness.model.js` and `admin/assets/js/admin-witness-form.js` | The database, the admin | A save is refused, or a witness has no list |
| 6 | The witness page shows `image_credit`, and a list thumbnail links to that page | Pictures, Resource records | A photo is published without the credit that its licence requires |
| 7 | A code is set once from `witness_counters`. No route changes it, and a deleted number is not used again | The database | A citation by code points at another document |
