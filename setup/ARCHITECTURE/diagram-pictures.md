# Diagram pictures

A reader explores a diagram that is drawn once as a picture, such as the dating of the life of Jesus, with the same gestures as the other diagrams and a key in text beside it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Pointer, keyboard and zoom | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `/evidence/dating-diagram.html`, `/evidence/jerusalem-diagram.html` | `element` | Arbor, Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `mountPanZoom` | `export` | Diagram gestures |
| `.diagram-viewport`, `.diagram-world` | `class` | Diagram gestures |
| `.view-switch` | `class` | Public components |
| `--z-map-fullscreen`, `--z-map-fullscreen-controls` | `global` | Public design tokens |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-diagram-pictures.test.js` covers row 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The Diagrams switch lists the same diagrams, in the same order, on `frontend/evidence/arbor.html` and on each diagram picture page | Arbor | A reader on one diagram cannot reach another |
| 2 | Each number drawn in a diagram picture has the same place in the page's key list | None. | A number points the reader to the wrong place |
| 3 | Each diagram picture page has the `diagram-fullscreen-toggle` button in the footer toolbar and links `diagram-picture-fullscreen.css`. `diagram-picture-fullscreen.js` sets the class `diagram-fullscreen` on the body, and that stylesheet hides the sidebar, headings, key and footer text by their class names and keeps the zoom controls over the picture. `Escape` leaves full screen and does not reach the sidebar's own `Escape` listener (checked by `api/tests/guide-diagram-pictures.test.js`) | Public page shell, Public components | A page has no full-screen view, or the sidebar or footer stays over the picture |
