# Maps

Places in the story of Jesus are pinned on maps, so a reader sees where events happened.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `evidence` rows: `id`, `title`, `slug`, `timeline_era`, `gospel_category`, `map_location`, `map_x`, `map_y`, `published_draft` | `table` | Evidence records |
| `map-data` page block | `snapshot` | Publishing (`api/scripts/embed-initial-data.js`) |
| Pin placement and map detail edits | `user action` | Admin |
| Region choice, pointer, keyboard and zoom | `user action` | Visitor |
| `first-century-reference.json`, the AD 30 places, roads and boundaries that the map checker reads | `snapshot` | `api/scripts/check-maps/` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/maps.js` | `export` | API wiring |
| `GET /maps`, `GET /maps/:map_key` | `route` | Public data access, MCP server |
| `maps`, `map_pins` | `table` | Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getMaps`, `getMapByKey`, `readEmbeddedData` | `export` | Public data access |
| `delegate`, `createElement`, `batchWrite`, `showToast`, `revalidateInBackground` | `export` | Public DOM helpers, Public data access |
| `computePinOffsets` | `export` | Visual placement |
| `AdminMapsClusterPins` | `global` | Visual placement |
| `AdminEraUtils` | `global` | Timeline |
| `Admin` | `global` | Admin shell |
| `getById` | `export` | Evidence records |
| `db`, `pickWritable`, `runUpdate`, `cachedStatement` | `export` | Configuration, Database access |
| `requireAuth`, `ERRORS`, `sendError`, `parseIdParam`, `escapeHTML` | `export` | Server core |
| `https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson` | `service` | Outside (Natural Earth data) |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-maps.test.js` covers these rows, by number. `api/tests/guide-modules.test.js` covers sections 1 to 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The public `maps-render.js` and the admin `maps-pins.js` fan overlapping pins with `computePinOffsets` from `cluster-map-pins.js`. The admin calls it through `window.AdminMapsClusterPins`, with no zoom argument | Visual placement | Pins that the editor shows in one place are spread differently on the public page |
| 2 | The map generator and the checker both load roads, boundaries and lakes through `loadAncientFeatures()`, which reads `ancient-features.geo.json` | None | The checker passes while the map shows something else |
| 3 | Each pin in the `map-data` block has every field that `maps-render.js` reads from a pin | Publishing | A pin has no era colour or category mark until the live data arrives |
| 4 | `/assets/images/maps/` revalidates and uses `?v=`. After `api/scripts/generate-maps/` rewrites an SVG, a new migration bumps `?v=` on `maps.image_path` | Deploy and server, Database | Returning browsers keep the old map artwork |
| 5 | Each map page has one image with the id `map-image` and an empty `src`. `renderRegion()` sets `src` and `alt`, and `.map-image` stays `width: 100%; height: auto`, because the maps differ in shape | Public page shell | A fixed size distorts some maps, or a map page shows an empty box |
| 6 | Every map page has one element with the id `map-tooltip`, a child of the main element and outside the `map-viewport` element, and `.map-tooltip` is `position: fixed`, so its `left` and `top` are window coordinates from `maps-tooltip-position.js` | Public page shell | The tooltip shows away from its pin |
