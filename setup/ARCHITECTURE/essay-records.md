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
| `context_essays` | `table` | Content index, Drafts, Publishing, Search |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `paginate`, `cachedStatement` | `export` | Database access |
| `getChildren`, `replaceChildren`, `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams` | `export` | Server core |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp`, `AdminFigureCaptions`, `AdminFootnotesPanel`, `AdminInsertImage` | `global` | Admin editor parts |
| `AdminMlaSources` | `global` | Sources |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-essay-records.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `ABSTRACT_MAX_LENGTH` equals the abstract `maxLength` of the essay, response and historiography edit pages. `FOOTNOTE_MAX_LENGTH` and `FOOTNOTE_MAX_COUNT` equal the two limits in `admin/assets/js/admin-footnotes-panel.js` | Debate and historiography records, Admin editor parts | The admin types text that the API then refuses on save |
| 2 | `POST` and `PUT` of essays, responses and historiography call `validateJournalFields` with the column spec of their type before the model. Only responses pass `allowStrength: true` | Debate and historiography records | A bad value reaches the database and returns a general error that names no field |
| 3 | Each column spec in `api/lib/journal-field-validation.js` names every entry of `WRITABLE_COLUMNS` in its model, except `slug`, `abstract` and `strength`, which have their own checks | Debate and historiography records | A new column is written without a type check |
