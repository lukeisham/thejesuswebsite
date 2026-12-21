# Maps

Places in the story of Jesus are pinned on maps, so a reader sees where events happened.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `evidence` rows: `id`, `title`, `slug`, `timeline_era`, `gospel_category`, `map_location`, `map_x`, `map_y`, `published_draft` | `table` | Evidence records |
| `map-data` page block | `snapshot` | Publishing (`api/scripts/embed-initial-data.js`) |
| Pin placement and map detail edits | `user action` | Admin |
| Region choice, pointer, keyboard and zoom | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/maps.js` | `export` | API wiring |
| `GET /maps`, `GET /maps/:map_key` | `route` | Public data access, MCP server |
| `maps`, `map_pins` | `table` | Pictures, Publishing, Resource records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getMaps`, `getMapByKey`, `readEmbeddedData` | `export` | Public data access |
| `delegate`, `createElement`, `batchWrite`, `showToast`, `revalidateInBackground` | `export` | Public DOM helpers, Public data access |
| `computePinOffsets` | `export` | Visual placement |
| `mountPanZoom` | `export` | Diagram gestures |
| `AdminMapsClusterPins` | `global` | Visual placement |
| `AdminEraUtils` | `global` | Timeline |
| `Admin` | `global` | Admin shell |
| `getById` | `export` | Evidence records |
| `db`, `pickWritable`, `runUpdate`, `cachedStatement` | `export` | Configuration, Database access |
| `requireAuth`, `ERRORS`, `sendError`, `parseIdParam`, `escapeHTML` | `export` | Server core |
| `AdminImagePicker` | `global` | Pictures |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-maps.test.js` covers these rows, by number. `api/tests/guide-modules.test.js` covers sections 1 to 3 and the Maps `files` list in `modules.json`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The public `maps-render.js` and the admin `maps-pins.js` fan overlapping pins with `computePinOffsets` from `cluster-map-pins.js`. The admin calls it through `window.AdminMapsClusterPins`, with no zoom argument | Visual placement | Pins that the editor shows in one place are spread differently on the public page |
| 2 | Each live map SVG has the `viewBox` that `MAP_VIEWBOXES` in `api/lib/map-geo.js` gives, and the pre-commit hook reads the same export (checked by `api/tests/guide-maps.test.js`) | Tooling | The map image is distorted or pins drift |
| 3 | Each pin in the `map-data` block has every field that `maps-render.js` reads from a pin | Publishing | A pin has no era colour or category mark until the live data arrives |
| 4 | `/assets/images/maps/` revalidates and uses `?v=`. After any change to a map SVG, a new migration bumps `?v=` on `maps.image_path` (checked by `api/tests/guide-maps.test.js`) | Deploy and server, Database | Returning browsers keep the old map artwork |
| 5 | Each map page has one image with the id `map-image` and an empty `src`. `renderRegion()` sets `src` and `alt`, and `.map-image` stays `width: 100%` and `height: auto`, because the maps differ in shape | Public page shell | A fixed size distorts some maps, or a map page shows an empty box |
| 6 | Every map page has one element with the id `map-tooltip`, a child of the main element and outside the `map-viewport` element, and `.map-tooltip` is `position: fixed`, so its `left` and `top` are window coordinates from `maps-tooltip-position.js` | Public page shell | The tooltip shows away from its pin |
| 7 | The map base image is chosen or uploaded through the Pictures picker (`AdminImagePicker.mount`) in the map details panel, and choosing one saves `image_path` at once, unlike the name and description, which wait for the Save button; clearing it saves the empty path at once too. Alt, caption and credit edits keep the path and save to the registry through the picker. `maps` is exposed to Pictures for the usage scan over `image_path` | Pictures | An editor picks a base image, leaves without saving, and the map keeps the old artwork, or the usage scan misses a map picture |
| 8 | Each map SVG ends with the block between the `START` and `END` markers that `api/scripts/map-furniture/build-map-furniture.js` writes from `MAP_FURNITURE` in `api/scripts/map-furniture/map-furniture-config.js` and from `MAP_BBOXES` and `MAP_VIEWBOXES` (checked by `api/tests/guide-maps.test.js`). The art above the block is drawn by hand and never generated. How to edit either is in `docs/maps/README.md` | Tooling | A hand edit to the key is lost at the next build, or the key and scale bars no longer match the art and its bounds |
| 9 | The preload link that `api/scripts/embed-initial-data.js` writes in each map region page's `<head>` has the same `href` as the `image_path` that `renderRegion()` sets as the `src` of the `map-image` picture. The map image is not lazy: it has `fetchpriority="high"` and no `loading="lazy"` (checked by `api/tests/guide-maps.test.js`) | Publishing | The browser fetches one address and the page shows another, or the picture waits for the module chain and the largest paint comes late |
