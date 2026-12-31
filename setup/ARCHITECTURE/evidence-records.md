# Evidence records

Holds each piece of evidence with its picture, place, time and sources, so that the admin enters it once and every page tells the same facts.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Record fields in a `req` body, with `mla_source_ids`, `identifier_ids`, `link_evidence_ids`, `link_context_ids` and `resource_list_keys` | `route` | Signed-in admin |
| The `timeline_era`, `timeline_period`, `gospel_category`, `map_location`, `page` and `limit` query values | `route` | Visitor and AI agents |
| A list of changes and `dry_run` at `POST /evidence/batch` | `route` | Signed-in admin and the owner's agent |
| Form fields, the publish buttons and the bulk actions of the evidence pages | `user action` | Admin |
| The dedicated picture fields `image`, `image_alt`, `image_caption`, `thumbnail_path` and `image_display_path` | `route` | Signed-in admin, through the Pictures picker |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/evidence.js` | `export` | API wiring |
| `GET /evidence` | `route` | Public data access |
| `GET /evidence/categories` | `route` | Public data access |
| `GET /evidence/site-map` | `route` | Public data access |
| `GET /evidence/:slug` | `route` | Public data access, MCP server |
| `PUT /evidence/:id` | `route` | Admin editor parts |
| `GET /evidence/admin` | `route` | Collections, Archaeological sites, Agent tool, Diagram pictures |
| `POST /evidence/batch` | `route` | Agent tool |
| `evidenceModel`, `getById` | `export` | Publishing, Maps |
| `evidencePurl`, `PURL_PATH` | `export` | Publishing |
| `ALL_COLUMNS`, `ERA_ORDER`, `PERIOD_ORDER` | `export` | Timeline |
| `evidence` | `table` | Arbor, Collections, Maps, Pictures, Publishing, Resource records, Timeline, Content index, Search, Save records, Archaeological sites, Database, MMDD, Footnote notes, Diagram pictures |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `AdminRecordList` | `global` | Admin shell |
| `isAiParts` | `export` | AI highlight |
| `listAiUses` | `export` | Pictures |
| `mountAiUses` | `export` | Admin editor parts |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `getChildren`, `replaceChildren`, `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `sendRichTextError`, `parseIdParam`, `validatePageParams`, `refuseStateChange`, `isIdArray` | `export` | Server core |
| `validatePassageFields`, `findBadPassageField` | `export` | ESV verses |
| `place_pins` | `table` | Maps |
| `evidence_mla_sources` | `table` | Database |
| `VALID_LIST_KEYS`, `getListKeysForEvidence`, `setEvidenceLists` | `export` | Resource records |
| `PEOPLE_GROUPS` | `export` | Resource records |
| `resource-lists-field` | `element` | Resource records |
| `LIST_LABELS` | `export` | Resource records |
| `AdminHttp` | `global` | Admin API client |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |
| `AdminEditorUtils`, `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp`, `AdminFigureCaptions`, `AdminFootnotesPanel`, `AdminRichTextEditor` | `global` | Admin editor parts |
| `applyRichTextFields`, `isAiUses` | `export` | Essay records |
| `AdminImagePicker`, `AdminInsertImage`, `AdminPictureLibrary` | `global` | Pictures |
| `pictures` | `table` | Pictures |
| `existingAvifPath` | `export` | Uploads and images |
| `AdminMlaSources` | `global` | Sources |
| `mmdd-field` | `element` | MMDD |
| `GET /maps/places/:evidenceId`, `PUT /maps/places/:evidenceId`, `DELETE /maps/places/:evidenceId` | `route` | Maps |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-evidence-records.test.js` covers rows 1 to 5, 9, 11 to 14 and 16, and the agent key of row 15, by text scan. Rows 6, 7 and 10 are behaviour rules, covered by `api/tests/evidence-route.test.js`, which also covers the God rule of row 11. Row 18 is covered by `admin/tests/admin-evidence-bulk.test.js`. Row 17 is covered by the admin tests of the two fields and the scaffold. Row 15 is covered by `api/tests/evidence-route.test.js`, `page-sync.test.js` and `record-saves.test.js`. Row 8 is covered by `api/tests/guide-public-text-helpers.test.js`. Row 19 is covered by `api/tests/guide-evidence-records.test.js` and `api/tests/site-map-eras.test.js`, and row 20 by `api/tests/guide-evidence-records.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `ALL_COLUMNS` in `api/models/evidence.model.js` names every column of the `evidence` table | Database, Timeline | A new column is saved but never reaches a page |
| 2 | `updateComposite` rewrites a set of linked sources, identifiers, evidence, context or resource lists only when the request body holds that array. An empty array clears the set. A body with `gospel_category` also rewrites the resource lists (row 7). `UpdateRecord.saveEvent` sends neither these arrays nor the category | Admin editor parts, Timeline | A drag in the timeline editor erases the links or list rows of the record |
| 3 | Both editor pages, `admin-timeline-taxonomy.js` and the `timeline_era` CHECK hold the same eras. Each public era chip names one of them | Database, Evidence and challenge pages | An era cannot be chosen, a save fails, or a chip finds nothing |
| 4 | Both editor pages and the `gospel_category` CHECK hold the same categories. Each public category chip names one of them | Database, Evidence and challenge pages | A category cannot be chosen, a save fails, or a chip finds nothing |
| 5 | `VALID_FILTERS` in the model equals the filter keys that `evidence-list.js` reads from the page address, and each chip of the evidence list page names one of them or `all` | Evidence and challenge pages | A filter looks active but the list shows every record |
| 6 | A `primary_verse` or `secondary_verse` that is not a valid reference gets a 400 that names the field, and no record is written. Absent, null or blank values are skipped | ESV verses (`api/lib/passage-reference.js`) | A bad reference is saved, and the verse stays as fallback text |
| 7 | A record of `gospel_category` `ot-predictions` or `events` is always in the list of the same key. Leaving the category removes it from that list. A prediction is never in `ot-verses` | Resource records | A record is missing from its page or stays on it, or a prediction shows among the other Old Testament verses |
| 8 | Evidence `description` is a version 1 JSON document with `description_plain` beside it, the plain shadow derived server-side on every save and no format marker beside the description. Figure nodes are extracted to the Pictures section in the standard figure box, aligned figures keeping their float, and the primary picture and derivative columns and verse validation are untouched | Essay records, Public text helpers, Public figures | Figures stay buried in the description, or a description save disturbs the primary picture or verse checks |
| 9 | The dedicated evidence picture is a registered picture chosen through the Pictures picker and insert flow, keeping its derivative and dimension columns; the read joins `pictures` for the registry credit as `image_credit`. No file in this module calls the Uploads and images intake directly: the evidence backfill is owned by Pictures and registers through the upload pipeline. `evidence` is exposed to Pictures for the usage scan over the dedicated columns and `description` | Pictures, Evidence and challenge pages | A second intake path drifts from the pipeline, or the usage scan misses an evidence picture and lets it be deleted |
| 10 | A save that would leave a `timeline_period` outside its `timeline_era`, as `api/lib/timeline-periods.js` groups them, gets a 400 that names the field. A body with one of the two is checked against the stored value of the other. A record without one of them passes | Timeline, Admin editor parts | The timeline draws a record in one era and the era filter finds it in another |
| 11 | A record with a `trinity_person` has `is_god` 1. The model sets it, the table `CHECK` refuses the other pair, and `admin-trinity-field.js` locks its God box. The route, the editor element and the `CHECK` hold the same three persons | Database | A person of the Trinity is stored as not God, or a chosen person cannot be saved |
| 12 | `getAllPublished` and the `evidence-list-data` query order by `created_at`, then `id`, both newest first | Publishing (`api/scripts/embed-initial-data.js`) | A record shows on two pages of the list, or the first paint differs from the live list |
| 13 | Each save of a record raises `version_update` by 1. A `PUT /evidence/:id` that sends another number than the stored one gets a 409 and writes nothing. The edit page and the agent's `text` command send the number that they read. A body without it is saved, as the timeline editor sends only its own fields | Admin editor parts, Timeline, Agent tool | A later save overwrites an earlier one with no warning |
| 14 | `event_group` is the subcategory of an `events` record. A save of any other category clears it. `api/lib/event-groups.js`, the `event_group` `CHECK` and `GROUP_LABELS` in `admin-event-group-field.js` hold the same keys in the same order | Database | A save is refused, or a record of another category counts as an event |
| 15 | `POST /evidence/batch` saves every change or none, at most 100 records. `dry_run` makes the same writes and rolls them back. It takes the field rules of `api/lib/evidence-update-checks.js`, as a single save does, and answers the saved ids in `saved`. The agent key may send it | Publishing (`api/services/page-sync.js`), Save records, Server core, Agent tool | A batch is half saved, a preview changes data, or a changed record keeps its old page |
| 16 | Each evidence editor keeps its gospel category select control, hidden. `evidence-category-field` sets it and fires its `change` event, which the event group, Trinity and map pin fields follow | Admin editor parts, Resource records | A category choice saves, but the fields for it do not show |
| 17 | "Save all" saves the record, then the map pin and the MMDD card if `dirty` is true. Each `save()` answers false when it fails, and a record with a failed part is not published | Maps, MMDD, Admin editor parts | A typed pin or position is lost with a "Saved" message |
| 18 | The bulk screen saves record fields only after a preview, through `POST /evidence/batch`. Pin changes are outside that transaction and are saved one by one. "Export selected (JSON)" downloads `evidence-changes.json` | Maps | A change reaches the live site unchecked, or a half-saved import looks complete |
| 19 | The public site map groups records under the Timeline eras only, through `PERIODS_BY_ERA` in `api/lib/site-map-eras.js`, and names each era with the Timeline's `ERA_LABELS`. It has no heading of its own | Timeline, Evidence and challenge pages | The map and the Timeline name or place a record differently |
| 20 | A record number (`evidence.id`) is permanent and public: a rename keeps it, and it is never given to a second record. A migration that rebuilds the `evidence` table carries the ids and the `sqlite_sequence` counter over, as migration 156 does for the Wikipedia article table | Database, Publishing | A deleted record's number goes to a new record, and an old citation opens the wrong one |
