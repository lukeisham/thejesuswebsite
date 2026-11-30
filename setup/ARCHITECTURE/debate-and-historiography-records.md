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
| `GET /popular-challenges/admin`, `GET /academic-challenges/admin` | `route` | Admin shell |
| `GET /popular-challenges/:slug`, `GET /academic-challenges/:slug`, `GET /responses`, `GET /responses/:slug`, `GET /historiography`, `GET /historiography/:slug` | `route` | Public data access |
| `GET /responses/admin/:id`, `PUT /responses/:id`, `GET /historiography/admin/:id`, `PUT /historiography/:id` | `route` | Admin editor parts |
| `popularChallengesModel`, `academicChallengesModel`, `responseModel`, `historiographyModel` | `export` | Publishing |
| `challenges` | `table` | Content index, Drafts, Publishing |
| `responses` | `table` | Content index, Drafts, Publishing, Search |
| `historiography` | `table` | Content index, Drafts, Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `paginate`, `cachedStatement` | `export` | Database access |
| `getChildren`, `replaceChildren`, `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams` | `export` | Server core |
| `validateJournalFields`, `HISTORIOGRAPHY_COLUMNS`, `RESPONSE_COLUMNS` | `export` | Essay records |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp`, `AdminFigureCaptions`, `AdminFootnotesPanel`, `AdminInsertImage` | `global` | Admin editor parts |
| `AdminImagePicker` | `global` | Uploads and images |
| `AdminMlaSources` | `global` | Sources |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-debate-and-historiography-records.test.js` covers rows 1 to 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `getDetailBySlug` in `api/models/response.model.js` returns `challenge_title`, `challenge_slug` and `challenge_type` (the `academic_popular` value), from a published challenge only | Essay and response pages | The challenge link is missing, or points to the wrong section or a missing page |
| 2 | The admin historiography pages and `HISTORIOGRAPHY_PERIODS` in the validator hold the periods of the `historiography_period` CHECK | Essay records, Database | A period cannot be chosen, a save fails, or the list shows a raw key |
| 3 | The response routes refuse a published response with no `challenge_id` on `POST` and `PUT`, as the `responses` CHECK does | Database | The save returns a general database error that names no field |
| 4 | `Admin.getAllChallenges` reads the two admin challenge lists, which send drafts and published rows as a plain array with `challenge_title` | Admin shell | A response editor offers no challenge or not all of them, and a save removes the link |
