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

## 4. Cross-module behaviour

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The Diagrams switch lists the same diagrams, in the same order, on `frontend/evidence/arbor.html` and on each diagram picture page | Arbor | A reader on one diagram cannot reach another |
| 2 | Each number drawn in a diagram picture has the same place in the page's key list | None. | A number points the reader to the wrong place |
