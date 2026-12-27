# MMDD

Gives each evidence record a place and links in the coming Mobile Multi Dimensional Diagram, seen only by the admin.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `nodes`, `parents` and `children` in a `req` body | `route` | Signed-in admin |
| The rows and the Save MMDD button of the MMDD card | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/mmdd.js` | `export` | API wiring |
| `mmdd-field` | `element` | Evidence records |
| `mmdd_nodes`, `mmdd_links` | `table` | Database |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam` | `export` | Server core |
| `evidence` | `table` | Evidence records |
| `Admin` | `global` | Admin shell |
| `showToast` | `global` | Admin components |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-mmdd.test.js` covers rows 1 and 2 by text scan. `api/tests/mmdd-route.test.js` covers rows 1, 3 and 4.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Only `api/models/mmdd.model.js` reads or writes `mmdd_nodes` and `mmdd_links`, and every `/mmdd` route has `requireAuth` | Every module with a public read | MMDD data shows on the public site |
| 2 | The route, the card and the `relationship_type` `CHECK` hold the same link types. The route and the `subfield` `CHECK` accept the same characters | Database | A type or key that the card offers cannot be saved |
| 3 | A record has one position in each subfield that holds it, and a point holds one record within its subfield. Coordinates are whole numbers, local to the subfield | Database | Two records draw on one point |
| 4 | A link runs from parent to child. A save replaces every link that touches the record, so it also changes what the linked records show | Evidence records | A save from a page that was opened earlier removes a newer link |
