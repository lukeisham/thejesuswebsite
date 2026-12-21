# Visual placement

Placement rules for timeline, arbor and map clusters: dot spacing, labels, offsets, edge routes and zoom stacks. Public pages and admin editors must place items alike, so each rule lives in one shared module.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `BASE_PX_PER_PERIOD`, `TIMELINE_CANVAS_HEIGHT_PX` | `export` | Timeline |
| `computePeriodLayout`, `periodCentre`, `isDensePeriod`, `visiblePeriodRange`, `DENSE_COLUMN_OPTIONS` | `export` | Timeline |
| `DENSITY_SPREAD`, `getClusterDensity`, `computeDotPositions`, `computeLabelModes`, `DENSE_LABEL_SCALE`, `LABEL_FULL`, `LABEL_TRUNCATED`, `LABEL_HIDDEN` | `export` | Timeline |
| `DOT_CLEARANCE_PX`, `layoutLabelsBesideNodes`, `computeLeaderLine` | `export` | Timeline |
| `computeZoomStacks`, `fitStackView`, `STACK_MAX_DOTS` | `export` | Timeline |
| `offsetXToPixels`, `pixelsToOffsetX`, `offsetYToPixels`, `pixelsToOffsetY`, `boxPixelsToCrossAxisPixels`, `crossAxisToTopPercent`, `topPercentToCrossAxis`, `clampToPeriod`, `clampDragOffsetX`, `clampOffsetY` | `export` | Timeline |
| `computeEdgePath` | `export` | Arbor |
| `computePinOffsets` | `export` | Maps |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-visual-placement.test.js` covers rows 1 to 4, 6 and 7 by text scan. Behaviour test: `admin/tests/cluster-logic-bridges.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | A bridge in `admin/assets/js/cluster-logic-bridge/` imports names and publishes them. It holds no function, no constant and no renamed export. Its only statements are imports and assignments to a global whose name starts with Admin | Arbor, Maps and Timeline bridge owners | A bridge with logic is a second copy of a rule, so the editor shows a different layout with no error |
| 2 | In each admin diagram page, a bridge script tag comes before every script that reads its global, because classic scripts run in document order | Admin diagram pages | The reader sees an undefined global, so the editor places items differently with no error |
| 3 | A script reads only the names that its bridge exports. A name that no bridge exports is undefined | Admin editor scripts under `admin/assets/js/` | The editor places items differently from the public page with no error |
| 4 | A cluster-logic module uses no document or window, so the bridges and the node tests load it with no page. It takes data in and returns data | Bridges and node tests | A module that touches the page cannot load in a test or a bridge |
| 5 | Adapter logic (DOM measuring, data-shape conversion) lives in the canonical module or the admin caller, never in a bridge. A change to a module's exports updates its bridge in the same change | Admin caller scripts, Arbor, Maps and Timeline | A bridge drifts into a second copy of a rule, and the editor and the public page part ways |
| 6 | Both renderers pass their period list as `periodOrder` to `computeDotPositions`: `frontend/assets/js/timeline/timeline-render.js` passes `TIMELINE_PERIODS`, and `admin/assets/js/admin-timeline/timeline-events.js` passes `window.AdminTimelineGeometry.TIMELINE_PERIODS` | Timeline | A staircase run ends at a different period in the editor, so the two pages show different columns |
| 7 | `DOT_PITCH_PX` in `frontend/assets/js/cluster-logic/cluster-placement.js` equals `--timeline-hit-cap` in `frontend/assets/css/base/variables.css` | Public design tokens | The hit cap and the dot pitch drift apart, so a dot's hit area no longer matches its neighbour |
