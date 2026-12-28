# Map labels

Each named place has one trusted record, so that every map and list agrees about it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `popular_name`, `bible_name`, `first_century_name`, `modern_name` and `pleiades_number` in a `req` body | `route` | Signed-in admin |
| The name fields, the Save buttons and the list filters | `user action` | Admin and visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/map-labels.js` | `export` | API wiring |
| `GET /map-labels` | `route` | Public data access, AI agents |
| `GET /map-labels/admin`, `PUT /map-labels/:id` | `route` | Resource records, Map labels |
| `map_labels` | `table` | Save records, Resource records |
| `map_label_identifiers` | `table` | Resource records |
| `findPlace` | `export` | Maps |
| `textValue`, `createLink`, `mapCell`, `pleiadesCell`, `recordMapKeys`, `startPlaceTable` | `export` | About and resources pages |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `registryHref` | `export` | Public text helpers |
| `db` | `export` | Configuration |
| `pickWritable`, `runUpdate`, `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam` | `export` | Server core |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |
| `showToast` | `export` | Public DOM helpers |
| `getMapLabels` | `export` | Public data access |
| `numberSql`, `saveNumber` | `export` | Database access |
| `createPagedList`, `sliceRows` | `export` | Site chrome scripts |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-map-labels.test.js` covers rows 1 to 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The place map key list of the resource model (`api/models/resource.model.js`) and the map list in `place-table.js` hold the five keys of `MAP_VIEWBOXES` in `api/lib/map-geo.js` | Maps, Resource records | A row links to no map page, or drops a map |
| 2 | Each `map_labels` row that `database/schema.sql` seeds has the point of an entry in `api/scripts/map-places/map-places.js` or `map-areas.js` | Database, Maps | A list gives a place a different position from the map art |
| 3 | No map label file requires `api/models/evidence.model.js`. A label and an evidence record stay separate | Evidence records | A change to a record breaks the labels |
| 4 | The Places page and `frontend/resources/map-labels.html` hold every element id that `place-table.js` builds from that page's prefix | About and resources pages | A table stays empty, or shows no loading or error state |
| 5 | The Pleiades number of a label is in an `identifiers` row linked through `map_label_identifiers`. `database/schema.sql` seeds both beside the labels | Database, Resource records | A label loses its Pleiades link |
