# Sources

Keeps one shared list of bibliography sources, so that the admin enters a book, article or website once and cites it from any record.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `initialSourceIds`, `hintVariant` | `export` | Admin editor parts, Debate and historiography records, Essay records, Evidence records, News and blog records, Document records |
| Citation fields in a `req` body | `route` | Signed-in admin |
| Attach, Remove, Edit and Save buttons of the bibliography panel | `user action` | Admin record editors |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `AdminMlaSources`, `AdminMlaSources.mount` | `global` | Debate and historiography records, Essay records, Evidence records, News and blog records, Document records |
| `api/routes/sources.js` | `export` | API wiring |
| `mlaSourceModel` | `export` | Resource records |
| `mla_sources` | `table` | Database access, Save records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `runUpdate` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam` | `export` | Server core |
| `Admin`, `Admin.api` | `global` | Admin shell |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-sources.test.js` covers rows 1 to 4 and 6 by text scan. `api/tests/sources-route.test.js` covers rows 5 and 6. Row 2 is also covered by `api/tests/guide-admin-editor-parts.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The columns of a linked source (`MLA_COLUMNS` in `api/models/relations/junctions.js`) equal the columns of a listed source (`ALL_COLUMNS` in `api/models/mla-source.model.js`) | Database access | A public bibliography lacks a field that the admin panel shows |
| 2 | A citation in a document body is an atomic `mla` node holding the linked source id in `sourceId`, inserted at the cursor from the bibliography panel and never hand-typed. The bibliography is the attached sources, not only the cited ones. Detaching a cited source warns first naming how many citations it breaks, a node whose source is detached or deleted shows a broken-citation state in admin and renders nothing publicly, and blog citations render parenthetically while other types render as a superscript bibliography link | Public text helpers, Admin editor parts | A citation the admin inserts renders as nothing, or detaching a source silently breaks every citation to it |
| 3 | Each page that mounts the panel sends the result of `getSelectedIds` as `mla_source_ids` | Debate and historiography records, Essay records, Evidence records, News and blog records, Document records | The admin attaches a source, the save succeeds and the link is not stored |
| 4 | A save with every citation field blank is refused twice. The panel shows `Enter at least one field before saving.` and sends no request. `api/routes/sources.js` answers 400 with error code E-INPUT-001 to a POST, and to a PUT whose resulting row is blank, using `hasCitationContent` in `api/models/mla-source.model.js`. The panel judges the row as it will be after the save, so the keys of its `FIELD_GROUPS` equal the model's writable columns | API wiring | A blank source row is stored and shows as an empty bibliography entry |
| 5 | A citation field is sent as text or null. `api/routes/sources.js` answers 400 with error code E-INPUT-038 and names the field for any other value | Admin record editors, through the bibliography panel | The save fails with a server error that names no field |
| 6 | A source has no publish state. A source that a record still cites is not deleted: `countCitations` counts, and `getCited` reads, every citation table of `database/schema.sql`, and `api/routes/sources.js` answers 400 with E-INPUT-046 | Database, every record that cites | A published citation loses its source |
