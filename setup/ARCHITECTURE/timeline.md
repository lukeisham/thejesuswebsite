# Timeline

Events from the life of Jesus appear in order, so a reader sees what happened when.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `evidence` rows: `id`, `slug`, `title`, `timeline_era`, `timeline_period`, `primary_verse`, `secondary_verse`, `gospel_category`, `map_location`, `timeline_offset_x`, `timeline_offset_y`, `published_draft` | `table` | Evidence records |
| `timeline-data` page block | `snapshot` | Publishing (`api/scripts/embed-initial-data.js`) |
| Node drags and saves | `user action` | Admin |
| Pointer, keyboard, era choice and zoom | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/timeline.js` | `export` | API wiring |
| `GET /timeline` | `route` | MCP server |
| `GET /timeline/nodes` | `route` | Public data access |
| `getTimelineNodes` | `export` | Publishing (era snapshots) |
| `AdminEraUtils` | `global` | Maps |
| `isMousePointer` | `export` | Maps |
| `recordCardHTML` | `export` | Maps |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getTimelineNodes`, `readEmbeddedData` | `export` | Public data access |
| `delegate`, `batchWrite`, `createElement`, `debounce` | `export` | Public DOM helpers |
| `mountPanZoom` | `export` | Diagram gestures |
| `escapeHTML`, `formatVerse`, `renderBadge`, `showToast`, `announce`, `revalidateInBackground` | `export` | Public text helpers, Public DOM helpers, Public data access |
| `esvPassageUrl`, `ERA_LABELS` | `export` | Public text helpers |
| `BASE_PX_PER_PERIOD`, `TIMELINE_CANVAS_HEIGHT_PX` | `export` | Visual placement |
| `computePeriodLayout`, `periodCentre`, `visiblePeriodRange` | `export` | Visual placement |
| `getClusterDensity`, `DENSITY_SPREAD`, `placeNode`, `sizeEventSquares` | `export` | Visual placement |
| `clampToPeriod`, `offsetXToPixels`, `pixelsToOffsetX`, `offsetYToPixels`, `pixelsToOffsetY`, `boxPixelsToCrossAxisPixels`, `crossAxisToTopPercent`, `topPercentToCrossAxis`, `clampDragOffsetX`, `clampOffsetY` | `export` | Visual placement |
| `AdminTimelineClusterDensity`, `AdminTimelinePlacement`, `AdminTimelineText`, `AdminTimelineEventSquares` | `global` | Visual placement |
| `AdminTimelineOffsets`, `AdminTimelineEraHeadingPlacement`, `AdminTimelinePeriodLayout` | `global` | Visual placement |
| `Admin`, `AdminAuth`, `showToast`, `UpdateRecord` | `global` | Admin shell, Admin API client, Admin components, Admin editor parts |
| `ALL_COLUMNS`, `ERA_ORDER`, `PERIOD_ORDER` | `export` | Evidence records |
| `db`, `requireAuth`, `ERRORS`, `sendError` | `export` | Configuration, Server core |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-timeline.test.js` covers these rows, by number. `api/tests/guide-modules.test.js` covers sections 1 to 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `timeline-render.js` and the admin `timeline-events.js` place every node with `placeNode`, the admin through `window.AdminTimelinePlacement`. `manual-placement.js` uses no `document` or `window` | Visual placement | The editor shows a node in one place and the public page in another |
| 2 | `BASE_PX_PER_PERIOD` and `TIMELINE_CANVAS_HEIGHT_PX` equal the admin `BASE_PX_PER_PERIOD` and `CANVAS_HEIGHT_PX`, and the admin `#timeline-axis` has that height. No other script under `frontend/assets/js/timeline/` or `frontend/assets/js/cluster-logic/` declares `BASE_PX_PER_PERIOD`. `OFFSET_LIMIT_X` (10) and `OFFSET_LIMIT_Y` equal the offset clamps in `api/models/evidence.model.js` | Visual placement, Evidence records | A node dragged to one spot shows at another, or the API clamps a value that the editor allows |
| 3 | `manual-placement.js` and `timeline-node-drag.js` convert offsets only through `timeline-offsets.js` (the drag through `window.AdminTimelineOffsets`), with no inline copy of a mapping or the canvas height. `timeline_offset_x` runs along the time axis and `timeline_offset_y` across it, at every width | Visual placement | A mapping drifts from the shared one, or a layout swaps the two offsets |
| 4 | The timeline heading tokens are equal in the public and admin token files. `ERA_BAND_LANES` equals the lane count in both heading stylesheets | None | A heading sits on the bar, or a third lane is cut off |
| 5 | A dot has no label, leader line or stack on either page. Its name shows only in the hover tooltip | None | Text or lines return to one page only, and the two part ways |
| 6 | `queryTimelineSnapshot` returns `getTimelineNodes` with no era, and `NODE_COLUMNS` holds `timeline_offset_x` and `timeline_offset_y` | Publishing | Nodes sit at the wrong place on an era page until the live data arrives |
| 7 | `Axis.eraStartX` returns the left edge of the first period slot of an era, as `layoutEraMarkersHorizontal` does. `admin/assets/css/admin-diagrams/timeline-canvas.css` draws no ::after spine on `.admin-timeline-canvas` | None | A divider sits half a slot inside its era bar, or a second spine stays still while the timeline zooms |
| 8 | No timeline script or stylesheet builds a second layout by width: no MOBILE_QUERY in `frontend/assets/js/timeline/` or `frontend/assets/js/cluster-logic/`, and no --vertical class in the timeline stylesheets. The two width rules are on the phone box: it fills the screen above the footer, and a swipe up or down on it scrolls the page (diagram gestures row 2) | Diagram gestures | A phone gets a different layout from a desktop, and the two part ways |
| 9 | The period list is identical, in order, in `TIMELINE_PERIODS` (public and admin) and `PERIODS_BY_ERA` (`api/lib/timeline-periods.js` and `admin-timeline-taxonomy.js`). The `timeline_period` CHECK holds the same periods, in any order. Both `PERIODS_BY_ERA` lists put each period in the same era | Evidence records | A period is not drawn, or an event sits in a different slot in the editor |
| 10 | The pages in `frontend/evidence/timeline/` have the same markup apart from the parts that belong to one era (the end of the breadcrumb trail included) and the `timeline-data` block | Publishing | A fix to shared markup reaches some pages only |
| 11 | `admin/assets/css/admin-diagrams/timeline-canvas.css` has no `html`, `body` or `main` selector without `.admin-diagram-page`. The `<body>` of each admin diagram page carries that class | Admin shell, Arbor, Maps | A bare rule reshapes each admin page, or an editor loses its full-height canvas |
| 12 | Admin timeline and maps scripts get the era class only from `AdminEraUtils.eraToKebab`, and `admin/diagrams/timeline.html` and `admin/diagrams/maps.html` load `admin-era-utils.js` first | Maps | A dot or pin loses its era colour |
| 13 | `--timeline-canvas-height` equals `TIMELINE_CANVAS_HEIGHT_PX`. `--timeline-container-min-height` equals `CONTAINER_MIN_HEIGHT` | None | The canvas height the script expects differs from the one the stylesheet draws |
| 14 | `--timeline-dot-size`, `--timeline-tooltip-width`, `--timeline-grid-size`, `--timeline-grid-dot-radius`, `--timeline-rule-width`, `--tracking-caps` and `--opacity-muted` are equal in the public and admin token files | None | The editor draws a size that the public page does not |
| 15 | Timeline stylesheets hold no literal `font-weight`, `z-index`, `opacity` or px, rem, em size, except `0`, `1px`, `@media` conditions and the zoom-divided max(1px, …) forms. Admin `timeline-tokens.css` is exempt | None | A literal drifts from its token, and a size differs between two files |
| 16 | The eras in `ERA_ORDER` are the eras that `mcp-server/tools/getTimelineEvents.js` accepts and that have a page with a `queryTimelineSnapshot` block | Publishing, MCP server | An agent is refused a real era, or an era page has no first-paint data |
| 17 | `queryTimelineSnapshot` and `GET /timeline/nodes` both come from `getTimelineNodes`, so the era snapshot and the public list hold the same events, columns and narrative order. Both hold each `evidence` column that `timeline-render.js` reads | Publishing | An era page lacks a field until the live data arrives, or redraws on each view |
| 18 | The public page gets events only through `getTimelineNodes`. `GET /timeline` is for AI agents and keeps `description` | Public data access, MCP server | The page downloads text that it never draws, or an agent loses `description` |
| 19 | Only `period-layout.js` turns a period index into a position along the time axis, because periods differ in width. Both pages count only published records for the widths | Visual placement | A node, era bar or era jump lands where an equal-width period would be, or the editor's periods differ from the public ones |
| 20 | `placeNode` clamps each drawn x offset with `clampToPeriod`. The stored value does not change | Visual placement | A node saved in a period that later narrows is drawn in a neighbouring period |
| 21 | The public tooltip and the admin `timeline-tooltip.js` show title, location, category and verse, in that order. The public map card is the same `recordCardHTML` | Maps | An admin checks one set of facts and a visitor reads another |
| 22 | `timeline-render.js` and the admin `timeline-events.js` draw the period caption strip with `computePeriodCaptionLayout` and the names in `PERIOD_LABELS`, both from `timeline-period-captions.js` (the admin through `window.AdminTimelinePeriodCaptions`); no other script declares `PERIOD_LABELS`, and `timeline-period-captions.js` uses no `document` or `window`. The dates on captions and era headings come only from `ERA_DATES` and `PERIOD_DATES` in `timeline-dates.js` (the admin through `window.AdminTimelineDates`). The strip has a name line and a date line. `--timeline-period-band-height` and `--timeline-period-date-height` are equal in the public and admin token files, the name line is shorter than `--space-xl` in each, and both heading stylesheets put the strip at `top: var(--timeline-heading-band-height)` | Visual placement | The editor and the public page show different names or dates, or the strip covers the era bar or the top row of dots |
| 23 | A mouse over a dot lights every dot of its period and rings that dot alone, on both pages: `timeline-dot--cluster-glow` on the public page, `admin-timeline-event--cluster-glow` in the editor | None | One page lights a period and the other does not, or the hovered dot is lost among the lit ones |
| 24 | `timeline-render.js` and the admin `timeline-events.js` take the dot's shape class from `dotCategoryClass` in `timeline-dot-category.js` (the admin through `window.AdminTimelineDotCategory`), and no other script names a dot shape class | None | A record is a diamond on one page and a circle on the other |
| 25 | A zoom keeps the bottom of the period caption strip still: `getZoomAnchorY` in the public `timeline-zoom.js`, and the same anchor in the editor's `timeline-zoom.js`. Behaviour test: `frontend/assets/js/timeline/tests/timeline-zoom.test.js` | Diagram gestures | The top row of dots slides under the captions as the visitor zooms |
| 26 | The editor's panel sends `timeline_era` and `timeline_period` together, and lists only the periods of the chosen era | Evidence records | The API refuses each change of era |
| 27 | `timeline-render.js` and the admin `timeline-events.js` size each event square with `sizeEventSquares` (the admin through `window.AdminTimelineEventSquares`). A record is inside a square by its drawn position alone. An event is a sub-event of a nearby event when its verses fall within that event's verses. A draft, a theme or an OT prediction sizes none. A square sits under the dots and its sub-events and never grows on hover or selection | Visual placement | A record is inside an event in the editor and outside it on the public page, or a square covers the records it holds |
| 28 | Each public period caption names its period in `data-period`. A mouse or keyboard on it lights that period's span, and a click keeps it lit until a second click or Escape. The editor has no highlight | None | The captions stop lighting their periods |
