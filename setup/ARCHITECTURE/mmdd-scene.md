# MMDD scene

Draws the evidence with depth, one way for the visitor and the editor, so that what the admin arranges is what the public sees.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| A loader of diagrams, `mountPanZoom`, and what an arrival or a failed load does | `export` | MMDD viewer, MMDD |
| The diagram box and the travel controls | `element` | MMDD viewer, MMDD |
| Clicks on records and choices, and the `[` and `]` keys | `user action` | Visitor or admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `createStage` | `export` | MMDD viewer, MMDD |
| `project` | `export` | MMDD |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-mmdd-scene.test.js` covers rows 1 to 4 by text scan. Behaviour tests: `frontend/assets/js/mmdd/scene/tests/`, with `mmdd-keyboard.test.js` for row 5.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | A scene module imports only other scene modules. The caller gives the loader and `mountPanZoom` | MMDD viewer, MMDD | The editor pulls in the public API client, or the public page pulls in admin code |
| 2 | No scene module writes HTML as a string. A diagram file becomes elements through the field list in `mmdd-render-artwork.js` | MMDD | An uploaded file puts a script or a link on the page |
| 3 | The physics moves only an offset on screen. No scene module saves a point | MMDD | A record drifts from where the admin put it |
| 4 | At most `MAX_DIAGRAMS` (5) diagrams are on the page | MMDD viewer | The page slows as diagrams are added |
| 5 | Each pointer action has a key: a record and a choice are buttons, and `[` and `]` step back and forward | MMDD viewer, MMDD | A reader with a keyboard cannot travel |
| 6 | A journey step flies the camera to the record with an ease in and out, and a new step replaces a running flight | MMDD viewer, MMDD | Two flights fight, and the view lands away from the record |
| 7 | Under reduced motion the camera jumps, the line does not move, and cards take their places at once | MMDD viewer, MMDD | A reader who asked for less motion still gets it |
