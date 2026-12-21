# Essay records

Holds each contextual essay and sets the limits on long articles, so that a mistake is refused with a clear reason before it is stored.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Essay fields in a `req` body, with `footnotes`, `breakouts`, `mla_source_ids`, `link_evidence_ids` and `link_context_ids` | `route` | Signed-in admin |
| The `page` and `limit` query values | `route` | Visitor and AI agents |
| Form fields and the publish buttons of the essay pages | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/essays.js` | `export` | API wiring |
| `GET /essays` | `route` | Public data access |
| `GET /essays/:slug` | `route` | Public data access, MCP server |
| `GET /essays/admin/:id`, `PUT /essays/:id` | `route` | Admin editor parts |
| `essayModel` | `export` | Publishing |
| `validateJournalFields`, `HISTORIOGRAPHY_COLUMNS`, `RESPONSE_COLUMNS` | `export` | Debate and historiography records |
| `applyRichTextFields`, `validateBodyField`, `validateDocument`, `plainText`, `plainTextFromMarkdown`, `emptyDocument`, `findBrokenAtomics` | `export` | Debate and historiography records, Evidence records, News and blog records, Publishing, Database |
| `context_essays` | `table` | Content index, Pictures, Publishing, Search |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `paginate`, `cachedStatement` | `export` | Database access |
| `getChildren`, `replaceChildren`, `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `refuseStateChange` | `export` | Server core |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp`, `AdminFigureCaptions`, `AdminFootnotesPanel`, `AdminRichTextEditor` | `global` | Admin editor parts |
| `AdminImagePicker`, `AdminInsertImage`, `AdminPictureLibrary` | `global` | Pictures |
| `showToast` | `global` | Admin components |
| `pictures` | `table` | Pictures |
| `AdminMlaSources` | `global` | Sources |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-essay-records.test.js` covers rows 1 to 3, row 8 and the footnote tables by text scan. Behaviour tests cover rows 4 and 5. Rows 6 and 7 are covered by `api/tests/guide-admin-editor-parts.test.js` and `api/tests/guide-public-text-helpers.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `ABSTRACT_MAX_LENGTH` equals the abstract `maxLength` of the essay, response and historiography edit pages. `FOOTNOTE_MAX_LENGTH` and `FOOTNOTE_MAX_COUNT` equal the two limits in `admin/assets/js/admin-footnotes-panel.js` | Debate and historiography records, Admin editor parts | The admin types text that the API then refuses on save |
| 2 | `POST` and `PUT` of essays, responses and historiography call `validateJournalFields` with the column spec of their type before the model. Only responses pass `allowStrength: true` | Debate and historiography records | A bad value reaches the database and returns a general error that names no field |
| 3 | Each column spec in `api/lib/journal-field-validation.js` names every entry of `WRITABLE_COLUMNS` in its model, except `slug`, `abstract` and `strength`, which have their own checks | Debate and historiography records | A new column is written without a type check |
| 5 | `updateComposite` rewrites each child set and link set only when its key is present, and an empty array clears the set | Debate and historiography records, News and blog records, Admin editor parts | Breakouts, identifiers or footnotes vanish after an unrelated save |
| 4 | In a markdown body, `N` in the `fn` marker is the position of the footnote in its list, never a row id. In a document body the footnote node holds its text in the document and numbering follows node order, so reordering cannot strand a marker; the footnote child tables stay until markdown retirement | Debate and historiography records, Public text helpers | A save re-inserts the footnote rows, so a marker that holds a row id points to the wrong note |
| 6 | `essay_content` carries `essay_content_format` and `essay_content_plain` beside it: the format is markdown for an unconverted row and document for a version 1 JSON document, the plain shadow is derived server-side on every save and never trusted from the client, and detail and list shapes state the format. A document body is accepted only through the schema validator in `api/lib/rich-text-document.js`, which refuses an unknown block, mark or attribute naming the field and path; a markdown string under the document marker and a document under the markdown marker are both refused. Abstract and author bio stay plain, breakouts stay exactly as they are, and the abstract and footnote limits in row 1 equal the admin behaviour | Admin editor parts, Public text helpers, Search, Publishing | Search, excerpts or meta read JSON or markdown syntax, or the admin accepts a body the API then refuses |
| 7 | Essay, response and historiography print in MLA manuscript style on A4 from `frontend/assets/css/pages/journal-print.css`: serif 12pt, double-spaced body, 2.54cm margins, centred title block, abstract and keywords after it, headings unnumbered in print, Works Cited with hanging indent, notes after the body, single column always, and a running header and page number only where the browser supports page margin boxes | Debate and historiography records | Print falls back to the general academic style, or a two-column screen layout prints in two columns |
| 8 | The essay thumbnail is a registered picture chosen through the Pictures picker and insert flow: `essay_thumbnail` and `essay_thumbnail_alt` are writable columns, named in the journal column spec `ESSAY_COLUMNS` in `api/lib/journal-field-validation.js`, and the list read joins `pictures` to name `essay_thumbnail_thumb_path` and `essay_thumbnail_effective_alt`. `context_essays` is exposed to Pictures for the usage scan over `essay_thumbnail` and `essay_content` | Pictures, Essay and response pages | A thumbnail save is refused as an unknown field, a list downloads the main copy, or the usage scan misses an essay picture and lets it be deleted |
