# Footnote notes

Lets an editor write a footnote once and reuse it on many records, so that a correction to the note reaches every record that cites it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `GET /footnote-notes`, `POST /footnote-notes`, `PUT /footnote-notes/:id`, `DELETE /footnote-notes/:id` | `route` | Signed-in admin |
| The `text` of a note, 1 to 1000 characters | `user action` | Signed-in admin |
| The rich-text body of each record field in `SOURCES` | `table` | Essay records, Debate and historiography records, News and blog records, Document records, Evidence records |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `GET /footnote-notes`, `POST /footnote-notes`, `PUT /footnote-notes/:id`, `DELETE /footnote-notes/:id` | `route` | Admin editor parts |
| `api/models/footnote-note.model.js` | `export` | API wiring |
| `api/routes/footnote-notes.js` | `export` | API wiring |
| `api/lib/rich-text-sources.js`, `SOURCES` | `export` | Database |
| `footnote_notes` | `table` | Database, Save records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams` | `export` | Server core |
| `pagedOrBoundedList` | `export` | Database access |
| `validateDocument`, `applyRichTextFields`, `MAX_FOOTNOTE_CHARS` | `export` | Essay records |
| `regenerateRecordPages`, `FAILED_HEADER` | `export` | Publishing |
| `context_essays`, `responses`, `historiography`, `blog_posts`, `challenges`, `witnesses`, `apologetics`, `world_events`, `evidence` | `table` | Essay records, Debate and historiography records, News and blog records, Document records, Evidence records |

## 4. Cross-module behaviour

`api/tests/guide-footnote-notes.test.js` covers rows 1 to 4. `admin/tests/admin-footnotes-panel.test.js` covers row 5.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | A footnote node holds `noteId` as an optional positive integer beside its `text`, and the body validator keeps it on every save | Essay records | A copy loses its link on the next save, and an edit no longer reaches it |
| 2 | A `PUT` rewrites the public page of each changed record through `regenerateRecordPages`, as a save of that record does | Publishing | A public page keeps the old note text until the next deploy |
| 3 | Each create, update and delete changes the notes and every cited body in one transaction, and a stored body that does not validate is skipped and logged, never overwritten | Database | A half-updated set of copies, or a body rewritten without its check |
| 4 | Every rich-text body field the propagation reads is listed in `SOURCES` in `api/lib/rich-text-sources.js`, which the checker in `api/scripts/check-rich-text.js` also reads | Database | A copy in a field left out of the list never receives an edit |
| 5 | The admin editor sets `noteId` only by Share or by inserting a saved note, and a changed local text clears it; Edit everywhere sends one `PUT` after a confirm and gives the same text to every footnote with that `noteId` in the open editor | Admin editor parts | A local edit is overwritten by a later shared save, or a shared edit leaves stale copies in the open editor |
