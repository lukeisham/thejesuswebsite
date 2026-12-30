# Maps

Places in the story of Jesus are pinned on maps, so a reader sees where events happened.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `evidence` rows: `id`, `title`, `slug`, `timeline_era`, `gospel_category`, `published_draft` | `table` | Evidence records |
| `map-data` page block | `snapshot` | Publishing (`api/scripts/embed-initial-data.js`) |
| Pin placement and map detail edits | `user action` | Admin |
| Region choice, pointer, keyboard, zoom, and the display of evidence pins and sites | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/maps.js` | `export` | API wiring |
| `GET /maps`, `GET /maps/:map_key` | `route` | Public data access, MCP server |
| `GET /maps/places/:evidenceId`, `PUT /maps/places/:evidenceId`, `DELETE /maps/places/:evidenceId` | `route` | Evidence records, Agent tool |
| `maps` | `table` | Pictures, Save records |
| `place_pins` | `table` | Resource records, Save records, Evidence records |
| `getMapByKey` | `export` | Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getMaps`, `getMapByKey`, `readEmbeddedData` | `export` | Public data access |
| `delegate`, `createElement`, `batchWrite`, `showToast`, `revalidateInBackground` | `export` | Public DOM helpers, Public data access |
| `computePinOffsets` | `export` | Visual placement |
| `getPlacedSites` | `export` | Archaeological sites |
| `recordCardHTML` | `export` | Timeline |
| `mountPanZoom` | `export` | Diagram gestures |
| `AdminMapsClusterPins` | `global` | Visual placement |
| `AdminEraUtils` | `global` | Timeline |
| `isMousePointer` | `export` | Timeline |
| `Admin` | `global` | Admin shell |
| `getById` | `export` | Evidence records |
| `db`, `pickWritable`, `runUpdate`, `cachedStatement` | `export` | Configuration, Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `escapeHTML` | `export` | Server core |
| `AdminImagePicker` | `global` | Pictures |
| `findPlace` | `export` | Map labels |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-maps.test.js` covers these rows, by number. `api/tests/guide-modules.test.js` covers sections 1 to 3 and the Maps `files` list in `modules.json`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The public `maps-render.js` draws each pin and site at its true `x` and `y`, and pins keep one screen size at every zoom (`--map-pin-unzoom`), so zooming in separates neighbours. Only the editor `maps-pins.js` fans overlapping pins, with `computePinOffsets` through `window.AdminMapsClusterPins`, with no zoom argument | Visual placement | A public pin shows away from its place, or close pins never come apart |
| 2 | Each live map SVG has the `viewBox` that `MAP_VIEWBOXES` in `api/lib/map-geo.js` gives, and the pre-commit hook reads the same export (checked by `api/tests/guide-maps.test.js`) | Tooling | The map image is distorted or pins drift |
| 3 | Each pin and site in the `map-data` block has every field that `maps-render.js` reads from it | Publishing | A pin has no era colour or category mark until the live data arrives |
| 4 | `/assets/images/maps/` revalidates and uses `?v=`. After any change to a map SVG, a new migration bumps `?v=` on `maps.image_path` (checked by `api/tests/guide-maps.test.js`) | Deploy and server, Database | Returning browsers keep the old map artwork |
| 5 | Each map page has one image with the id `map-image` and an empty `src`. `renderRegion()` sets `src` and `alt`, and `.map-image` stays `width: 100%` and `height: auto`, because the maps differ in shape | Public page shell | A fixed size distorts some maps, or a map page shows an empty box |
| 6 | Every map page has one element with the id `map-tooltip`, a child of the main element and outside the `map-viewport` element, and `.map-tooltip` is `position: fixed`, so its `left` and `top` are window coordinates from `maps-tooltip-position.js` | Public page shell | The tooltip shows away from its pin |
| 7 | The map base image is chosen or uploaded through the Pictures picker (`AdminImagePicker.mount`) in the map details panel, and choosing one saves `image_path` at once, unlike the name and description, which wait for the Save button; clearing it saves the empty path at once too. Alt, caption and credit edits keep the path and save to the registry through the picker. `maps` is exposed to Pictures for the usage scan over `image_path` | Pictures | An editor picks a base image, leaves without saving, and the map keeps the old artwork, or the usage scan misses a map picture |
| 8 | Each map SVG ends with the block between the `START` and `END` markers that `api/scripts/map-furniture/build-map-furniture.js` writes from `MAP_FURNITURE` in `api/scripts/map-furniture/map-furniture-config.js` and from `MAP_BBOXES` and `MAP_VIEWBOXES`, enlarged by the map's `scale` when its viewBox is larger than the others'. A map with `print` in its config also has the width and height in mm on its `<svg>` tag that `printSize()` in `api/scripts/map-furniture/furniture-scale.js` gives, and its key states that ratio (checked by `api/tests/guide-maps.test.js`). The art above the block is drawn by hand and never generated. How to edit either is in `docs/maps/README.md` | Tooling | A hand edit to the key is lost at the next build, the key and scale bars no longer match the art and its bounds, or a printed map no longer measures at the ratio its key states |
| 9 | An evidence record has at most one pin, in `place_pins`, stored as `lat` and `lng`. Each reader takes `x` and `y` from `latLngToPercent` for a map in the pin's `map_keys` | Publishing, Resource records | A marker shows on the wrong map, or two readers place it differently |
| 10 | Only a record of a category in `PINNABLE_CATEGORIES` (`api/models/map.model.js`) can have or show a pin, and the public map shows only a published one. OT predictions, parables, themes and records with no category have none. A pinned record that moves to such a category keeps its stored position. The admin pins by hand: a drop or a drag sends `x`, `y` and `map_key`, and the edit panel and `map-pin-field` send `lat`, `lng` and `map_keys`, all to `PUT /maps/places/:evidenceId` | Evidence records | A draft, or a record with no location of its own, shows on the public map |
| 11 | The map checkboxes of the pin panel in `admin/diagrams/maps.html` are the keys of `MAP_VIEWBOXES` (checked by `api/tests/guide-maps.test.js`) | Admin shell | A map cannot be chosen for a pin, or a save is refused |
| 12 | The editor reads `GET /maps` with a query that is new each time, and reads the pin counts again after a pin is saved or removed, because a public GET may be cached for 60 seconds (checked by `api/tests/guide-maps.test.js`) | Server core | The map selector and gallery show the pin counts from before the change |
| 13 | A map and its title print on one sheet. Each map page has a `print` button (the reader's own paper, A4) and a `print-giant` button (one A1 sheet, `.print-giant` in `maps-responsive.css`), and links `maps-pins.css`. `maps-interactions.js` drops the zoom before printing, and `maps-responsive.css` limits the picture height, and shrinks the frame and `.map-world` to the picture. `maps-pins.css` shows the pins in black, and `maps-responsive.css` shows the pin names (checked by `api/tests/guide-maps.test.js`) | Server core, Diagram gestures | A printed map spills onto a second sheet, loses its pins or puts them in the wrong places |
| 14 | The choices of `holding-pen-category` in `admin/diagrams/maps.html` are the values of `PINNABLE_CATEGORIES` (checked by `api/tests/guide-maps.test.js`) | Evidence records | Unpinned records of a category cannot be filtered |
| 15 | On screen a public pin or site shows its name only in the `map-tooltip` element, on mouse hover, as the card that `recordCardHTML` builds for the timeline too: title, location, category and verse. `maps-interactions.js` listens for `pointerover` and `pointerout`, which bubble to the pins layer, `maps-render.js` sets no `title` on a pin, and each map page links `badges.css` for the category (checked by `api/tests/guide-maps.test.js`) | Timeline | Names cover pins in a crowd, no card shows, the category loses its style, or a second browser tooltip covers the first |
| 16 | Each map page has the `map-fullscreen-toggle` button in the footer toolbar and links `maps-fullscreen.css`. `maps-fullscreen.js` sets the class `map-fullscreen` on the body, and that stylesheet hides the sidebar, headings and footer text by their class names. `maps-interactions.js` sets `--map-pin-unzoom` on `.map-world`, and the stylesheet uses it to keep each pin one small size at every zoom. `Escape` leaves full screen and does not reach the sidebar's own `Escape` listener (checked by `api/tests/guide-maps.test.js`) | Public page shell, Public components | A page has no full-screen view, or the sidebar or footer stays over the map |
| 17 | Each map key's `sources` in `api/scripts/map-furniture/map-furniture-config.js` names its sources briefly and ends with `Credits: About page.`, and the `map-sources` section of `frontend/about.html` gives the full credit for every source a key names (checked by `api/tests/guide-maps.test.js`) | About and resources pages | A key names a source whose licence asks for a full notice, and no page gives it |
| 18 | Each map page has the `map-evidence-toggle` and `map-sites-toggle` buttons in the footer toolbar. `maps-layer-toggle.js` sets `map-pins-off` or `map-sites-off` on the body, and `maps-pins.css` hides evidence pins or sites from that class on screen and in print. The map labels are part of the picture and stay (checked by `api/tests/guide-maps.test.js`) | Public page shell, Server core | A page cannot hide one kind of marker, or hidden markers still print |
| 19 | A map region page holds space for what a script adds after first paint: the breadcrumb line and the zoom toolbar (`maps.css`) and the footer year (`layout/footer.css`). `renderRegion()` hides the pins until the picture loads (checked by `api/tests/guide-maps.test.js`) | Public page shell, Public components | The page moves as it loads and fails the layout shift budget |
| 20 | A site shows on each map whose bounds hold its coordinates, only when it is published, and opens the page of the site. Its button and its marker draw the same amphora (checked by `api/tests/guide-maps.test.js`) | Archaeological sites | A draft shows on the public map, or a marker and its button look unrelated |
