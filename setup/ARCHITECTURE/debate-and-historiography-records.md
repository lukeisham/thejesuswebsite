# Debate and historiography records

Holds the challenges, the responses to them and the history of scholarship, so that each objection and its answer stay linked.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Challenge, response and historiography fields in a `req` body, such as `challenge_id`, `strength`, `historiography_period` and `mla_source_ids` | `route` | Signed-in admin |
| The `challenge_id`, `page` and `limit` query values | `route` | Visitor and AI agents |
| Form fields, the publish buttons and the delete buttons of the debate and historiography pages | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/popular-challenges.js`, `api/routes/academic-challenges.js`, `api/routes/responses.js`, `api/routes/historiography.js` | `export` | API wiring |
| `GET /popular-challenges`, `GET /academic-challenges` | `route` | Public data access |
| `GET /popular-challenges/:slug`, `GET /academic-challenges/:slug`, `GET /responses`, `GET /responses/:slug`, `GET /historiography`, `GET /historiography/:slug` | `route` | Public data access |
| `GET /responses/admin/:id`, `PUT /responses/:id`, `GET /historiography/admin/:id`, `PUT /historiography/:id` | `route` | Admin editor parts, Publishing |
| `popularChallengesModel`, `academicChallengesModel`, `responseModel`, `historiographyModel` | `export` | Publishing |
| `challenges` | `table` | Content index, Pictures, Publishing, Save records, Resource records, Footnote notes |
| `responses` | `table` | Content index, Pictures, Publishing, Search, Save records, Resource records, Footnote notes |
| `historiography` | `table` | Content index, Pictures, Publishing, Save records, Resource records, Footnote notes |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `listAiUses` | `export` | Pictures |
| `mountAiUses` | `export` | Admin editor parts |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `getChildren`, `replaceChildren`, `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `numberSql`, `readNumber`, `saveNumber` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `sendRichTextError`, `parseIdParam`, `validatePageParams`, `refuseStateChange` | `export` | Server core |
| `validateJournalFields`, `HISTORIOGRAPHY_COLUMNS`, `RESPONSE_COLUMNS`, `applyRichTextFields`, `validateDocument`, `findBrokenAtomics` | `export` | Essay records |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp`, `AdminFigureCaptions`, `AdminFootnotesPanel`, `AdminRichTextEditor` | `global` | Admin editor parts |
| `AdminImagePicker`, `AdminInsertImage`, `AdminPictureLibrary` | `global` | Pictures |
| `showToast` | `global` | Admin components |
| `pictures` | `table` | Pictures |
| `AdminMlaSources` | `global` | Sources |
| `identifiers` | `table` | Resource records |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-debate-and-historiography-records.test.js` covers rows 1 to 4 and 6 by text scan. Row 5 is covered by `api/tests/guide-admin-editor-parts.test.js` and `api/tests/guide-public-text-helpers.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `getDetailBySlug` in `api/models/response.model.js` returns `challenge_title`, `challenge_slug` and `challenge_type` (the `academic_popular` value), from a published challenge only | Essay and response pages | The challenge link is missing, or points to the wrong section or a missing page |
| 2 | The admin historiography pages and `HISTORIOGRAPHY_PERIODS` in the validator hold the periods of the `historiography_period` CHECK | Essay records, Database | A period cannot be chosen, a save fails, or the list shows a raw key |
| 3 | The response routes refuse a published response with no `challenge_id` on `POST` and `PUT`, as the `responses` CHECK does | Database | The save returns a general database error that names no field |
| 4 | `Admin.getAllChallenges` in `admin/debate/challenge-list.js` reads the two admin challenge lists, which send drafts and published rows as a plain array with `challenge_title` | Response editors in `admin/debate/` | A response editor offers no challenge or not all of them, and a save removes the link |
| 5 | Response `response_content`, historiography `essay_content`, and challenge `challenge_body` and `challenge_summary` are each a version 1 JSON document with its own plain-text shadow, maintained server-side on every save and validated through the same schema as essays, with no format marker beside any of them. The response challenge-required publish rule and `strength` validation are untouched, challenge picture columns are untouched, and summary cards read the document or its plain shadow. Challenges and historiography stay out of full-text search | Essay records, Admin editor parts, Public text helpers | A summary card shows document JSON, or a challenge save changes its picture or publish behaviour |
| 6 | Response and historiography thumbnails are registered pictures chosen through the Pictures picker and insert flow: `response_thumbnail` with `response_thumbnail_alt` and `historiography_thumbnail` with `historiography_thumbnail_alt` are writable columns named in the journal column specs `RESPONSE_COLUMNS` and `HISTORIOGRAPHY_COLUMNS`, and each list read joins `pictures` to name its thumbnail derivative and effective alt. The challenge dedicated picture read joins `pictures` for `challenge_picture_width`, `challenge_picture_height` and `challenge_picture_credit`. `challenges`, `responses` and `historiography` are exposed to Pictures for the usage scan | Pictures, Essay and response pages, Historiography pages, Evidence and challenge pages | A thumbnail save is refused as an unknown field, the challenge picture loses its reserved box or credit, or the usage scan misses a picture and lets it be deleted |
| 7 | A challenge save that sends `challenge_summary` or `challenge_body` replaces its `challenge_identifiers` rows with the identifiers that the two texts cite, as identifier nodes or [id:N] tokens. No challenge editor sends `identifier_ids` | Resource records, Evidence and challenge pages | A cited manuscript gets no badge on the challenge page and is missing from its times-cited figure |
