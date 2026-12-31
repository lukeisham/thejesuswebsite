# Event globe

Shows a reader where on Earth something happened, set against Jerusalem, so the distance between them can be grasped at a glance.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The holder element and the place: `lat`, `lng`, `radiusKm` and `label` | `export` | The caller of `mountGlobe` |
| Drag, wheel and arrow keys on the globe | `user action` | Visitor |
| Natural Earth `ne_50m_land.geojson`, read by `api/scripts/build-globe-land.js` | `snapshot` | Natural Earth |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `mountGlobe` | `export` | Document records |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-event-globe.test.js` covers rows 1, 2 and 4 by text scan, and row 3 on the committed rings.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `record-detail.js` reaches the globe only through `import()`, never a static import | Document records | Every record page downloads the coastline, and `api/scripts/preload-modules.js` preloads it |
| 2 | The holder has the class `globe`, and the page template that can show it links `components/globe.css` | Document records | The globe has no size or colours |
| 3 | No ring of `land.js` crosses itself. `api/scripts/build-globe-land.js` cuts the twists that simplifying leaves | `globe-projection.js`, which closes a ring cut by the horizon along the rim | At some view angles the whole disc fills with land |
| 4 | A wheel move over the globe turns it and does not scroll the page, as on the maps and diagrams. A Ctrl or Cmd wheel is left to the browser | Diagram gestures, whose maps and diagrams take the wheel the same way | The page scrolls under the reader over the globe alone |
