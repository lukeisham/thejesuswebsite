# Resource records

Holds the curated reading lists and the reference numbers of sources and objects, so that the admin maintains each entry in one place.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Resource and identifier fields in a `req` body, such as `list_key`, `item_type`, `in_holding_pen` and `external_url` | `route` | Signed-in admin |
| The `list_key`, `page` and `limit` query values | `route` | Visitor and AI agents |
| The add, move, drag, delete and save controls of the resource and identifier pages | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/resources.js`, `api/routes/identifiers.js` | `export` | API wiring |
| `GET /resources` | `route` | Public data access |
| `resources` | `table` | Content index, Search |
| `identifiers` | `table` | Database access |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `runUpdate`, `paginate`, `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams` | `export` | Server core |
| `Admin` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |
| `AdminRanking` | `global` | Admin ranking |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-resource-records.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each admin copy of the list keys equals the `list_key` CHECK: `admin-resources-topic.js` (keys and labels), `admin-resources-pen.js` (labels) and `admin/resources/index.html` | Database | A list cannot be chosen, shows a raw key, or a save is refused |
| 2 | `isHttpUrl` in `admin-identifiers.js` allows the same protocols as `safeHref` in `frontend/assets/js/utils/safe-url.js`, which the admin script cannot import | Public DOM helpers | An unsafe address becomes a link in the admin, or a safe one stops being a link |
| 3 | `IDENTIFIER_COLUMNS` in `api/models/relations/junctions.js` equals `ALL_COLUMNS` in `api/models/identifiers.model.js` | Database access | A public record lacks an identifier field that the admin page shows |
