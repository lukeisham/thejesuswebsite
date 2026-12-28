# MMDD viewer

Lets a visitor follow the evidence from one record to the next and see where each sits, once the admin is ready to show it.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| A `record` slug in the page address | `user action` | Visitor |
| Clicks, keys, the browser's Back and print | `user action` | Visitor |

## 2. Exposes

None.

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `createStage` | `export` | MMDD scene |
| `mountPanZoom` | `export` | Diagram gestures |
| `getMmddSubfields`, `getMmddDiagram`, `getMmddRecord` | `export` | Public data access |
| `showToast`, `announce` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-mmdd-viewer.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The page moves its diagram only through `mountPanZoom`, and links `diagram-viewport.css` | Diagram gestures | This diagram drags or pinches differently from the others |
| 2 | Only `mmdd-data.js` calls the API functions. Drawing stays in the scene modules | MMDD scene, Public data access | A change to loading breaks drawing |
| 3 | The page offers no copy of its contents. Print is a snapshot of the view on screen: the same layers, cards and line, without motion or page chrome | Public components | A copy gives scrambled text, or paper shows a different view |
| 4 | While the admin has the diagram off, the API answers 404 and the page says that it is not available | MMDD | Unready work shows to the public |
