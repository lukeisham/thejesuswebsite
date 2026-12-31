# Diagram gestures

A reader drags, pinches and keys the timeline, arbor and map diagrams the same way, so no diagram invents its own gestures and a phone shows the same diagram as a desktop.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Pointer, wheel and keyboard actions on a diagram box | `user action` | Visitor |
| Content box, home view, scale limits and an optional zoom anchor height | `export` | Timeline, Arbor, Maps, MMDD scene, Diagram pictures |
| `controls`, the zoom toolbar of the page footer | `element` | Timeline, Arbor, Maps, MMDD viewer, Diagram pictures |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `mountPanZoom` | `export` | Timeline, Arbor, Maps, MMDD viewer, MMDD, Diagram pictures |
| `.diagram-viewport`, `.diagram-world` | `class` | Timeline, Arbor, Maps, MMDD scene, MMDD viewer, MMDD, Diagram pictures |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-diagram-gestures.test.js` covers rows 1 to 3 and 6 by text scan, and the `controls` wiring of row 4. Behaviour tests: `frontend/assets/js/diagram-gestures/tests/pan-zoom.test.js`, `pan-zoom-math.test.js` and `pan-zoom-keyboard.test.js` cover rows 4, 5 and 7.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The timeline, arbor, map and MMDD scripts, and the Timeline and MMDD Editors, move their diagram only through `mountPanZoom`. None of them adds its own drag or wheel listener (mousedown, mouseup, touchstart, touchmove, touchend, wheel; a hover mousemove for a tooltip is not a drag). The MMDD Editor's own drag moves a record, not the diagram | Timeline, Arbor, Maps | One diagram drags, pinches or wheels differently from the others, and a fix to one misses the rest |
| 2 | `.diagram-viewport` keeps `touch-action: none` and `overflow: clip` in `diagram-viewport.css`, and in the editor's own copy of the rule (app law 1). The one change is `.diagram-viewport--page-scroll`, on the timeline pages only: on a phone it sets `pan-y`, so a swipe up or down scrolls the page | Timeline, Arbor, Maps | The browser takes the gesture to scroll or zoom the page, or scrolls the box to a focused item and shifts the diagram a second time |
| 3 | Each timeline, arbor, map detail, Pathways and diagram picture page links `diagram-viewport.css` and carries the `diagram-viewport` class on its diagram box. The Timeline and MMDD Editors carry the class and take their own copies of the rules | Timeline, Arbor, Maps | The box takes no gesture, or the focus ring and clip are missing, on that page only |
| 4 | Each pointer action has a key: arrows pan, `+` and `-` zoom, `0` and `Home` go back to the start, while the focus is in the diagram or on its footer controls. A key with Ctrl or Cmd is left to the browser | Timeline, Arbor, Maps | A reader with a keyboard cannot reach part of a diagram |
| 5 | A press under the drag threshold stays a click, so it still reaches the dot, node or pin under it. A drag swallows the click it ends with | Timeline, Arbor, Maps | A tap opens nothing, or a drag opens the item it started on |
| 6 | Each diagram page shows its zoom controls in `.footer__center`, its footer stays at the bottom of the screen, and a phone hides the `data-zoom-step` buttons | Timeline, Arbor, Maps, Public components | The controls scroll out of reach, or a phone shows buttons that a pinch replaces |
| 7 | A wheel move over a diagram pans it up, down and sideways, and does not scroll the page. A Ctrl or Cmd wheel zooms | Timeline, Arbor, Maps | A mouse cannot move a diagram up or down, or the page scrolls under the reader |
