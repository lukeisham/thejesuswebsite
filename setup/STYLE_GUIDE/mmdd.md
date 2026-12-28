# Depth Diagrams and the Flow Line

Keeps every depth diagram and journey line looking like one work, so that a diagram added months later still belongs with the first.

_Part of the [Style Guide](INDEX.md) — §15: the Pathways diagrams._

---

## §15 Depth Diagrams

A diagram is an engraved and coloured drawing with one lamplit journey line over it. The drawing is quiet, so that the line stands in stark contrast to it. The page around the box keeps the site's light look.

The lamplight is a separate overlay, not built into the diagrams. The journey line, its glow, the ink edge and the lamp pool are drawn over the drawing, so no drawing includes them.

| Subsection | Covers |
| :-- | :-- |
| §15.1 | Layers and depth cues |
| §15.2 | Artwork style names |
| §15.3 | Record cards |
| §15.4 | Flow line |
| §15.5 | Camera motion |
| §15.6 | Reduced motion |
| §15.7 | Phone |
| §15.8 | Print |
| §15.9 | Adding a diagram |
| §15.10 | Line, tone and colour |
| §15.11 | People |
| §15.12 | Zoom range |
| §15.13 | Four views |
| §15.14 | Free exploring |

### §15.1 Layers and depth cues

A diagram is flat drawings at different depths. The planes stay parallel to the screen. A visitor turns a place by changing between the drawings of §15.13.

| Item | Rule |
| :-- | :-- |
| Depth | `-300` to `2000`. A larger value is farther away |
| Size | `k = 1000 / (1000 + depth - focus depth)` |
| Far items | Fade with `k`, never below `0.35` |
| Near items | Fade out after `k = 1.5`, so they do not cover the view |
| Cut-off | Nothing is drawn when it is nearer than 200 units to the camera |
| Blur and shadow | No depth blur. Record cards take a shadow, and the flow layer takes the glow |

### §15.2 Artwork style names

A diagram file names a style for each shape. It never holds a colour or CSS.

| Style | Use | Look |
| :-- | :-- | :-- |
| `line` | Outlines and detail | `--mmdd-ink`, `--mmdd-line-width` |
| `line-strong` | Main outlines | `--mmdd-ink-strong`, `--mmdd-line-width-strong` |
| `fill` | Solid ground and walls | `--mmdd-fill`, thin outline |
| `fill-alt` | A second solid tone | `--mmdd-fill-alt`, thin outline |
| `water` | Sea, lake and river | `--mmdd-water`, thin outline |
| `accent` | The one thing to notice | `--mmdd-accent`, strong line, no fill |
| `label` | Names of parts | `--mmdd-label-size`, italic |
| `label-small` | Lesser names | `--mmdd-label-size-small`, italic |

### §15.3 Record cards

| State | Look |
| :-- | :-- |
| Standard | `--mmdd-card-bg`, `--mmdd-text`, `1px` `--mmdd-card-border`, `--shadow-card`, `--mmdd-card-width`, title only |
| Far | The same card, smaller and fainter by §15.1. Not a tab stop when `k` is under `0.6` |
| Current | `2px` `--mmdd-flow` border |
| Visited | `--mmdd-card-bg-visited` fill |
| Moved by physics | A thin leader line and a dot mark the true point |

### §15.4 Flow line

| Part | Look |
| :-- | :-- |
| Walked | `--mmdd-flow`, `--mmdd-flow-width`, long dashes with short gaps that move from parent to child |
| Glow | `--mmdd-glow` around the flow layer, in `--mmdd-flow` |
| Ahead | `--mmdd-flow-ahead`, the same width, moving dashes |
| `related` link | Long gaps (`4 16`), so it differs without colour |
| Speed | One dash period in `--duration-mmdd-flow` |

All of these belong to the lamplight overlay, never to a drawing. The setting of the diagram decides how the line stands out.

| Setting | Treatment |
| :-- | :-- |
| Outside | Ink edge: a dark ink line runs under the gold, and the whole drawing stays clear |
| Inside | Lamp pool: the drawing is dimmed, and stays clear only around the line, as by a lamp at night |

### §15.5 Camera motion

A journey step flies the camera to the record in `--duration-mmdd-flight` with an ease in and out. A new step replaces a flight that is still running.

### §15.6 Reduced motion

The camera jumps, the line does not move, and cards take their places at once.

### §15.7 Phone

The same diagram as a desktop, in a `70svh` box. Drag to move and pinch to zoom.

### §15.8 Print

Print is a snapshot of the view on screen: the same layers, cards and line, without motion. The page chrome is hidden. The diagram has no copy control.

### §15.9 Adding a diagram

A diagram belongs to one subfield of the MMDD Editor. Write a JSON file, then choose **Upload diagram** on the subfield's row. No deploy is needed.

| Item | Rule |
| :-- | :-- |
| Tile | 1000 × 1000 units. The top left corner is the subfield's `x`, `y`, `z` |
| Spacing | Set neighbouring subfields at least 1000 apart |
| Limits | At most 6 layers, 300 shapes and 40 KB |
| Numbers | From `-2000` to `3000` |
| Text | At most 80 characters in one label |

| Shape `type` | Fields |
| :-- | :-- |
| `path` | `d` |
| `line` | `x1`, `y1`, `x2`, `y2` |
| `rect` | `x`, `y`, `width`, `height` |
| `circle` | `cx`, `cy`, `r` |
| `ellipse` | `cx`, `cy`, `rx`, `ry` |
| `polygon` | `points` |
| `text` | `x`, `y`, `text` |

```json
{
  "layers": [
    { "depth": 300, "shapes": [{ "type": "rect", "style": "fill", "x": 100, "y": 500, "width": 800, "height": 300 }] },
    { "depth": 0, "shapes": [{ "type": "text", "style": "label", "x": 500, "y": 120, "text": "A courtyard" }] }
  ]
}
```

### §15.10 Line, tone and colour

| Item | Rule |
| :-- | :-- |
| Subjects | Maps, plans, sections and reconstructions share one manner |
| Line and tone | Clean, controlled parallel hatching and cross-hatching that builds tone as a copperplate does |
| Sharpness | Crisp at any size, for a single building and for a whole city |
| Distance | Soft watercolour for distant features |
| Colour | Used throughout, never loud or bright |

### §15.11 People

People are drawn in the manner of Rembrandt's drawings of the road to Emmaus. Each drawing is original, not a copy of one of his.

| Item | Rule |
| :-- | :-- |
| Line | A loose, quick pen line in brown ink, freer than the hatching around it |
| Tone | A light brown wash |
| Character | Posture and gait carry the figure, with cloaks and staffs where they fit |
| Faces | Hard to discern at every zoom |

### §15.12 Zoom range

| End | What shows |
| :-- | :-- |
| Farthest | Map level |
| Nearest | People as small figures whose faces are hard to discern. No closer |

### §15.13 Four views

| Item | Rule |
| :-- | :-- |
| Views | Each diagram has a north, an east, a south and a west drawing |
| Effect | Changing from one drawing to the next gives the illusion of turning in three dimensions. There is no free rotation |
| Agreement | All four show one ground plan, so that each object stays in its true place |

### §15.14 Free exploring

A visitor can leave the journey line and explore, in a semi-open way.

| Item | Rule |
| :-- | :-- |
| Controls | Click, zoom and move, within the zoom range of §15.12 |
| Lamplight | The overlay is off, so the drawing is clear |
| Limits | A visitor can move only towards places that have a diagram. There is no way into blank space |
