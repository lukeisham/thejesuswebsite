# MMDD

Lets a person trace a way through the evidence, by giving each record a place and links that the admin arranges.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `nodes`, `parents` and `children`, one position, a subfield `title` and place, a diagram file or `public`, in a `req` body | `route` | Signed-in admin |
| The MMDD card and the MMDD Editor page | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/mmdd.js` | `export` | API wiring |
| `mmdd-field` | `element` | Evidence records |
| `mmdd_nodes`, `mmdd_links`, `mmdd_subfields`, `mmdd_artwork`, `mmdd_settings` | `table` | Database |
| `mmddModel` | `export` | Publishing |
| `GET /mmdd`, `GET /mmdd/record/:slug`, `GET /mmdd/:subfield` | `route` | Public data access |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam` | `export` | Server core |
| `evidence` | `table` | Evidence records |
| `Admin` | `global` | Admin shell |
| `showToast` | `global` | Admin components |
| `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `createStage`, `project` | `export` | MMDD scene |
| `mountPanZoom` | `export` | Diagram gestures |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-mmdd.test.js` covers rows 1, 2, 5 and 8 by text scan. `api/tests/mmdd-route.test.js` covers rows 1, 3, 4, 6 and 7, and `admin/tests/admin-mmdd-canvas.test.js` the editor of row 5.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Only `api/models/mmdd.model.js` reads or writes the MMDD tables. Only `GET /mmdd`, `GET /mmdd/record/:slug` and `GET /mmdd/:subfield` are open, and they hold published records only | Every module with a public read | A draft shows on the public site, or MMDD data leaks into another response |
| 2 | The route, the card and the `relationship_type` `CHECK` hold the same link types. The route, the `subfield` `CHECK` and the `key` `CHECK` accept the same characters | Database | A type or key that the editor offers cannot be saved |
| 3 | A record has one position in each subfield that holds it, and a point holds one record within its subfield. Coordinates are whole numbers. A position names a registered subfield, and a used subfield is not deleted. The route keeps this, not the tables | Database | Two records draw on one point, or a position belongs to no diagram |
| 4 | A link runs from parent to child. The card's save replaces every link that touches the record, so it also changes what the linked records show | Evidence records | A save from a page that was opened earlier removes a newer link |
| 5 | The editor keeps data apart from drawing. `admin-mmdd-data.js` makes the calls, and `admin-mmdd-page.js` announces a loaded diagram with `mmdd:loaded`. `admin-mmdd-canvas.js` draws it with the public scene and saves each move with `placeNode` | Admin API client | A change to drawing breaks saving |
| 6 | A position is local to its subfield, and the subfield's `x`, `y`, `z` places it in the whole. A diagram carries each link that touches it, and the positions of linked records elsewhere | Future public diagram | A seam shows, or a trace stops at the edge of a subfield |
| 7 | While the `mmdd_settings` switch is off, every open route answers 404 and the sitemap leaves the page out. The admin routes work either way | MMDD viewer, Deploy and server | Unready work shows to the public, or the editor stops working |
| 8 | The upload check, the renderer and style guide §15.9 hold the same shape types, style names and limits | MMDD scene | A file is accepted and not drawn, or an author writes one that is refused |
