# Depth Diagrams and the Flow Line

Keeps every depth diagram and journey line looking like one work, so that a diagram added months later still belongs with the first.

_Part of the [Style Guide](INDEX.md) — §15: the Pathways diagrams._

---

## §15 Depth Diagrams

A diagram is an engraved and coloured drawing with one lamplit journey line over it. The drawing is quiet, so that the line stands in stark contrast to it. The page around the box keeps the site's light look.

The drawing, the animation and the pathway are separate but related, so that each is easier to create, to load and to stitch together.

| Part | Holds | Never holds |
| :-- | :-- | :-- |
| Diagram | The drawing of terrain, places, people and details | Movement, or the pathway |
| Animation | Weather, darkness, time of day and other effects (§15.24, §15.25) | Parts of the drawing |
| Pathway | The lamplight: journey line, glow, ink edge and lamp pool (§15.4) | Parts of the drawing |

| How they relate | Rule |
| :-- | :-- |
| Position | All three use the same ground plan and coordinates, so they line up at every zoom and view |
| Creation | Each can be made or changed without redrawing the others |
| Loading | The diagram loads first and can show alone. The others follow |
| Stitching | Neighbouring diagrams join edge to edge into one place. Animation and pathway run across the joins without a seam |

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
| §15.12 | Zoom range and detail levels |
| §15.13 | Four views |
| §15.14 | Free exploring |
| §15.15 | Vegetation |
| §15.16 | Walls and roofs |
| §15.17 | Temples and fortresses |
| §15.18 | Ground, water and boats |
| §15.19 | Animals |
| §15.20 | Main characters, other figures and crowds |
| §15.21 | Soldiers |
| §15.22 | Priests and religious figures |
| §15.23 | Civilians |
| §15.24 | Animation of weather and darkness |
| §15.25 | Time of day |
| §15.26 | Loading and performance of animation |
| §15.27 | Small details |
| §15.28 | Map and era labels between diagrams |
| §15.29 | Palette |
| §15.30 | Styles, views and limits for the engraved look |
| §15.31 | Level changes, record cards and line by level |
| §15.32 | Interiors, plans and sections |
| §15.33 | Stitching neighbouring diagrams |
| §15.34 | Evidence and imagination |
| §15.35 | Access |
| §15.36 | Slot numbers |
| §15.37 | Scale and compass |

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

### §15.12 Zoom range and detail levels

Zoom runs through four named levels, from farthest to closest. No zoom goes closer than Witness.

| Level | Name | People | Places | Line and tone |
| :-- | :-- | :-- | :-- | :-- |
| 1 | Atlas | None | Coasts, rivers, hills, roads, towns as small clusters, place names | Relief hatching and flat washes |
| 2 | Survey | None | Cities as a whole: walls, gates, main buildings, fields and groves | Masses hatched by side, little surface detail |
| 3 | Flick | Little flicks of the pen, about 4 to 12 pixels tall, that show movement and crowds | Streets: doors, windows, roof forms, trees, boats and large animals | Courses and textures suggested |
| 4 | Witness | Small figures, up to about 48 pixels tall, with posture and dress. Faces hard to discern | Houses and rooms, with the small details of §15.27 | Full hatching, wash and pen line |

| Item | Rule |
| :-- | :-- |
| Terrain | Every level shows terrain where relevant, with mountains and valleys in true proportion to each other |
| Key features | At Survey and Flick, the places and objects that matter to the records have a clearer outline than their surroundings, whether they stand in the foreground or the background. Depth fading (§15.1) and distance washes (§15.10) do not soften that outline |
| Change of level | New detail fades in as the visitor zooms. Nothing already shown jumps or moves |
| Dress and characters | §15.20 to §15.23 show in full at Witness. At Flick a main character is told apart by the garment tone only |

The effects of §15.24 grow with each level.

| Level | Animation |
| :-- | :-- |
| Atlas | None |
| Survey | Faint wind and the day and night cycle |
| Flick | Water, wind, dust and the day and night cycle |
| Witness | All effects |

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
| Start | An **Explore** button, beside the Back and Next buttons |
| Leave | A **Return to path** button, or choosing a record card |
| Record cards | Stay visible by level (§15.31) |
| Way on | A place with a neighbouring diagram shows its name at that edge |
| Limits | A visitor can move only towards places that have a diagram. There is no way into blank space |

### §15.15 Vegetation

Subjects in §15.15 to §15.20 follow the period and the region of their diagram. Where the evidence does not show a detail, draw it plainly and do not invent ornament.

| Subject | Rule |
| :-- | :-- |
| Species | Only plants of that place and time, such as olive, fig, vine, date palm, cypress, wheat, barley and reeds. No later arrivals such as prickly pear or eucalyptus |
| Trees | Shape of trunk and crown names the species. Leaves in short curved strokes over a muted green wash |
| Fields and vineyards | Rows that follow the slope of the ground |
| Scrub and grass | Small broken strokes, sparse on dry ground |
| Distance | Wash only, without single leaves |

### §15.16 Walls and roofs

| Subject | Rule |
| :-- | :-- |
| House walls | Rough stone or mud brick under plaster, with irregular courses showing where plaster is lost |
| Fine masonry | Dressed blocks with drawn margins, for royal and temple work |
| Field and terrace walls | Low dry stone, each stone loosely outlined, following the ground |
| Courtyard walls | Plain plaster, about head height, with one clear gate |
| Military walls | Thick and tall, with large blocks at the base, towers at intervals, a walkway and crenels. Heavier line and deeper cross-hatching than any other wall |
| Cut walls | In a plan or section, a cut wall is cross-hatched densely, so that it reads apart from a wall in view |
| Ruins | Broken top edge and fallen blocks. Never mix ruin and intact work without a reason in the evidence |
| Flat roofs | The usual house roof: beams, packed earth and plaster, a low parapet and an outside stair or ladder |
| Tiled roofs | Muted terracotta, only for Roman, Greek or royal buildings that had them |
| Thatch and awnings | Loose strokes for reed or brush shelters, and sagging cloth for awnings |

### §15.17 Temples and fortresses

| Subject | Rule |
| :-- | :-- |
| Temples | Symmetry, steps, platforms and columns carry the size. Pale stone with fine hatching, gold only where a source reports it |
| Courts and precincts | Show each boundary between courts clearly, with people for scale from Flick (§15.12) |
| Sacred interiors | Draw only what a source or an excavation supports |
| Fortresses | Set on the true lie of the land, with slope, ditch, gate and towers. Shadow side cross-hatched to show mass |
| Camps and siege works | Ordered rows, earth banks and ditches in looser line than stone |

### §15.18 Ground, water and boats

| Subject | Rule |
| :-- | :-- |
| Hills and rock | Hatching that follows the form of the slope |
| Roads and paths | Paving for Roman and city streets, worn earth elsewhere |
| Water | Horizontal strokes over a soft blue wash, with open paper for light |
| Boats | Timber lines, mast, sail and oars of the period, sized against the figures |
| Sky | Plain paper or the faintest wash. Clouds and storms follow §15.24 |

### §15.19 Animals

| Item | Rule |
| :-- | :-- |
| Kinds | Only those of that place and time: donkey, sheep, goat, ox, camel, horse, dog, cat and birds |
| Manner | The pen and wash of §15.11, with posture carrying the animal |
| Scale | True to the figures beside them |
| Use | Where daily life or a source calls for them, not as decoration. Horses mostly with soldiers and officials |

### §15.20 Main characters, other figures and crowds

A main character is a person the record is about. Every other person is a supporting figure or part of a crowd.

| Kind | Rule |
| :-- | :-- |
| Main character | The firmest line and the clearest pose, with open space around the figure. One garment tone that stays the same in all views and diagrams. No halo, glow or larger size |
| Supporting figure | A role shown by posture, dress or tool, such as soldier, fisher, merchant or priest. Lighter line than a main character |
| Crowd | A few drawn figures at the front, then heads and shoulders, then loose strokes and wash. Never one figure repeated in a visible pattern |
| Faces | Hard to discern for every kind, as §15.11 says |

### §15.21 Soldiers

The dress rules in §15.21 to §15.23 describe first-century Judea and Galilee. A diagram of another period takes its dress and gear from the evidence of that period.

| Kind | Rule |
| :-- | :-- |
| Roman soldier | Mostly auxiliaries: mail shirt over a short tunic, plain helmet, shield, spear, short sword and nailed sandals. Not the banded plate armour of film |
| Centurion | A crest across the helmet and a vine stick |
| Commander or governor's escort | A cloak, and a horse where the scene calls for one |
| Temple guard | Local dress with staff or spear, not Roman armour |
| Herodian and other royal troops | Told apart from Romans by shield shape and dress |
| Stance | Upright and grouped. Off duty, they lean, sit or play |

### §15.22 Priests and religious figures

| Kind | Rule |
| :-- | :-- |
| Priest serving in the Temple | White linen tunic, sash and wound cap, bare feet |
| High priest | Only in that office: blue robe with bells and pomegranates at the hem, ephod, breastpiece of twelve stones, and a turban with a gold plate. Gold and blue stay muted |
| Levite | Linen dress, often with an instrument or at a gate |
| Priest away from the Temple | Ordinary dress |
| Teacher, scribe or Pharisee | Ordinary dress with fringes on the mantle. A scroll or a seated pose shows a teacher. No mocking pose |

### §15.23 Civilians

| Kind | Rule |
| :-- | :-- |
| Men | Knee-length or longer tunic, mantle, belt and sandals |
| Women | Longer tunic, mantle and usually a head covering, with jars, baskets or children |
| Children | Shorter, with larger heads for their height, often moving |
| Fisher | Tunic tucked up, with nets and baskets |
| Farmer and shepherd | Short tunic or heavy cloak, with staff or tool |
| Merchant, official and the wealthy | Fuller cloth and a few richer garment tones |
| Labourer and slave | Short plain tunic, with a load or a task |
| Sick, poor and mourners | Drawn with dignity. Posture shows the state, never caricature |

No group has a stock face or body that marks it as good or bad.

### §15.24 Animation of weather and darkness

Weather and darkness are overlays, as the lamplight is. No drawing includes them. Motion is slow and slight, and never competes with the journey line.

| Effect | Rule |
| :-- | :-- |
| Wind | Mild sway in leaves, grass, awnings, sails and loose cloth. Trunks and buildings stay still |
| Clouds | Soft watercolour shapes that drift slowly in one direction |
| Water | A gentle shift of the surface strokes, stronger in a storm |
| Dust | Small, thin drifts over dry roads and open ground, raised by wind, feet or animals |
| Smoke and flame | A thin rising line, and a small flicker in lamps and fires |
| Storm | Darker sky wash, slanted rain strokes, stronger wind and higher waves. No rapid flashing |
| Darkness | The drawing dims slowly and evenly. The journey line and record cards stay clear |
| When | Storms and darkness appear only where the record or its source calls for them |

Under reduced motion (§15.6) every effect holds still: a storm or darkness shows as a still image. A visitor's device must stay smooth while dragging, so an effect that slows it is dropped. Print shows a still view.

### §15.25 Time of day

One drawing serves every time of day. The time is an overlay of colour. It casts no new shadows, because the hatching of the drawing carries the shading. Day is the standard.

| Time | Sky and colour | Lamps and sky lights |
| :-- | :-- | :-- |
| Morning | Pale rose and gold near the horizon, cool clear colour | Brightest sky in the east |
| Day | The colours of §15.10 | None |
| Twilight | Muted violet and amber, colour fading | Brightest sky in the west, first lamps lit |
| Night | Deep blue wash, hatching still readable | Small warm lamps and fires, faint stars, moon only where apt |

| Item | Rule |
| :-- | :-- |
| Choice | The record sets the time, from its source. With no source, it is day |
| Cycle | Where a record states no time, Survey and closer levels can pass slowly from morning to night. A stated time holds still |
| Views | East and west keep their true direction in all four views of §15.13 |
| Contrast | The journey line stays the strongest light at every time |

### §15.26 Loading and performance of animation

A visitor reads the diagram first. Animation is extra, and is the first thing to go when a device struggles.

| Stage | Rule |
| :-- | :-- |
| Order | The drawing, the record cards and the journey line show first. Weather and time of day follow |
| Loading state | The spinner of §10.3 covers the first diagram only. An effect that loads later shows no spinner |
| On demand | A diagram loads only the effects that it uses. A diagram with none loads no animation code |
| Failed effect | The still diagram stays, with a console warning and no message to the visitor |
| Page budget | The LCP budget of `setup/ARCHITECTURE/performance-and-caching.md` applies, and animation never delays it |

| Cost | Rule |
| :-- | :-- |
| Method | CSS and SVG only, with no library. Move only `transform` and `opacity` where possible |
| Filters | No live blur or turbulence filter on a moving part |
| Scope | Only what is in the box animates. Far diagrams hold still |
| Pause | Effects stop while the visitor drags or zooms, while the tab is hidden and while printing |
| Frame rate | At least 30 frames a second while dragging on a mid-range phone |
| Too slow | Drop effects in this order: clouds, dust, smoke and flame, water, wind, then rain. Darkness and time of day stay as still colour |
| Very slow device or connection | No animation at all. The drawing, record cards and pathway work fully without it |
| Reduced motion | No animation runs (§15.6) |

### §15.27 Small details

Small details (greebling) make a place look lived in. They follow the period and region of the diagram.

| Group | Examples |
| :-- | :-- |
| Household | Baskets, jars, pots, grinding stones, mats, lamps, a water cistern |
| Work | Nets, ropes, tools, sacks, a cart, a threshing floor |
| Ground | Loose rocks, pebbles, tufts of grass, ruts, fallen leaves |
| Planting | Stand-alone trees, a lone shrub, a vine over a doorway |
| Animals | A cat on a wall or in a doorway, a sleeping dog, hens, birds on a roof |
| Wear | Cracks in walls, patched plaster, chipped steps, stains below a roof edge |

| Item | Rule |
| :-- | :-- |
| Placement | In uneven small groups, where use or weather would leave them. Never in a repeated pattern |
| Density | Most near doors, markets and work places. Open ground stays calm |
| Attention | Lighter line than figures, and no detail competes with a main character or the journey line |
| Records | No detail hides a record card, or looks like evidence that no source supports |
| Views | A lone tree, a large rock or a cistern stays in its true place in all four views |
| Levels | Cracks, cats and household items show at Witness only. Stand-alone trees and large rocks show from Survey (§15.12) |
| Cats | Rare, at most one in a diagram |
| Budget | Details give way first when a drawing reaches the limits of §15.9 |

### §15.28 Map and era labels between diagrams

A map or era label covers a wait for the next diagrams, so that the wait reads as part of the journey. With no wait there is no label: a very fast computer and connection never show one, and very slow ones can show many.

| Item | Rule |
| :-- | :-- |
| Text | The name of the place, the map or the era that the visitor is moving into |
| When | Only when the next diagrams are still not ready about a quarter of a second after the move |
| Length | As long as the wait, and at least long enough to read, about one second |
| Slow load | After about three seconds, the spinner of §10.3 joins the label |
| Look | Large, quiet lettering over the current view, fading in and out. No blank screen |
| Honesty | The label never holds back a diagram that is ready for longer than it takes to read |
| Early loading | Loading of neighbouring diagrams starts before the visitor reaches them, so that a fast device has them ready |
| Access | Screen readers announce the label. Under reduced motion it appears and clears without a fade |

### §15.29 Palette

These colours take the place of the dark-ground values in §15.2 to §15.4.

| Role | Colour |
| :-- | :-- |
| Paper ground | `#f1e9d6` |
| Ink, line and hatching | `#3d3024` |
| Light ink, distance and fine detail | `#7a6650` |
| Figure pen line | `#4a3424` |
| Figure wash | `#a88468` |
| Sky wash | `#a9c0c6` |
| Hill wash | `#7f93a6` |
| Green wash | `#8ea083` |
| Earth wash | `#cdb58a` |
| Water wash | `#5f8fa3` |
| Stone wash | `#dcc79c` |
| Tile wash | `#b97b5c` |
| Main character garment tones | `#8c5a48`, `#66788a`, `#a58a58`, `#6f7d5c` |
| Pathway gold | `#ffd36b` |
| Ink edge | `#2a1d12` |
| Lamp pool veil | `#1b1612` at 70% |
| Record card | Dark ground `#211a14`, text `#f6ead0`, border `#ffd36b` |

| Item | Rule |
| :-- | :-- |
| Washes | See-through, so that hatching and paper show |
| Gold | Belongs to the pathway and record cards. A drawing uses no bright gold |
| Labels | Ink with a paper edge around each letter, so that they read over hatching |

### §15.30 Styles, views and limits for the engraved look

The upload check decides what a file can hold today (§15.2, §15.9). These rules are the target for the engraved look, and each applies once the check accepts it.

| Style | Use |
| :-- | :-- |
| `hatch` | Parallel lines for one step of tone |
| `hatch-cross` | Cross-hatching for shadow and cut walls |
| `hatch-fine` | Fine horizontal lines for water and soft shade |
| `wash-sky`, `wash-hill`, `wash-green`, `wash-earth` | Landscape washes |
| `wash-water`, `wash-stone`, `wash-tile` | Water, masonry and tiles |

| Item | Rule |
| :-- | :-- |
| Figures | Placed by position, height and pose name from one shared set, so that all people match |
| Files | One file for each view of §15.13 |
| Limits for one view | 6 layers, 600 shapes and 80 KB |
| Order of work | One ground plan first, then south, east, north and west |

### §15.31 Level changes, record cards and line by level

The level follows the height of a standing person on screen.

| Level | Person height | Record cards | Pathway |
| :-- | :-- | :-- | :-- |
| Atlas | Under 1 pixel | Current and next records | Thinnest |
| Survey | 1 to 4 pixels | Current, next and visited | Standard |
| Flick | 4 to 12 pixels | All in the box | Standard |
| Witness | 12 to 48 pixels | All in the box | Standard |

| Item | Rule |
| :-- | :-- |
| Constant size | Cards, labels and the pathway keep their screen size while the drawing zooms, except the thinner line at Atlas |
| Change | A level change cross-fades. A zoom that rests on a border does not flicker between levels |
| Crowded cards | Cards that would overlap at a far level join into one card with a count |

### §15.32 Interiors, plans and sections

| Kind | Use | Treatment |
| :-- | :-- | :-- |
| Reconstruction | The standard view of a place | Ink edge |
| Interior | A separate inside diagram, entered through its door or a record. No roof lifts off | Lamp pool |
| Plan | Where the layout of a building or city explains the record | Ink edge |
| Section | Where height, floors or what lies below ground explain the record | Ink edge |

An interior shares the walls, doors and windows of its outside diagram. A visitor leaves it by the same door.

### §15.33 Stitching neighbouring diagrams

| Must match at the joined edge | Rule |
| :-- | :-- |
| Terrain | Same height and slope, so that hills, valleys and water run on |
| Lines | Roads, walls and coasts meet end to end |
| Scale | One scale for both |
| Tone | Same hatching weight and washes. No frame or border |
| Views | All four views of both diagrams join |
| Time and weather | One time of day and one weather across the box, taken from the current record |

### §15.34 Evidence and imagination

A visitor can tell what is known from what the artist supplied.

| Grade | Meaning |
| :-- | :-- |
| Attested | A source or an excavation shows it |
| Reasoned | Inferred from comparable places of the period |
| Imagined | Supplied to make the scene whole |

| Item | Rule |
| :-- | :-- |
| Grade | Each building, main character and key feature has one |
| Default view | All grades are drawn alike |
| Evidence view | A button turns on an overlay: attested parts stay full, reasoned parts fade partly, imagined parts fade most. Labels name the grades, so tone is not the only signal |
| Sources | Each diagram has a short note that names its sources |
| Faces and likeness | No drawing claims to show how a person looked |

### §15.35 Access

| Item | Rule |
| :-- | :-- |
| Description | Each diagram has a short text that says what the place is and where the main things are. Each view adds its direction |
| Keyboard | Every action has a key or a button: move, zoom, turn, explore, return and the evidence view |
| Turning | North, East, South and West are buttons with a pressed state |
| Contrast | Text at least 4.5 to 1, and lines that carry meaning at least 3 to 1 (§11.1) |
| Colour | Never the only signal |
| Motion | §15.6 applies to every effect |
| Sound | None |

### §15.36 Slot numbers

A slot is the permanent place that a diagram fills. What fills a slot can change. The slot number never does.

| Part | Number for slot 42 |
| :-- | :-- |
| Slot | `0042` |
| Diagram, one for each view of §15.13 | `0042-D-N`, `0042-D-E`, `0042-D-S`, `0042-D-W` |
| Animation | `0042-A` |
| Pathway | `0042-P` |

| Item | Rule |
| :-- | :-- |
| Sequence | Four digits, given in the order that slots are made |
| Meaning | The number says nothing about place, era or importance |
| Never | A number is not changed, moved to another place or used again, also after its slot is retired |
| Change of content | A new drawing, animation or pathway keeps the number of its slot |
| Sharing | The diagram, animation and pathway of one place carry the same slot number |
| Empty part | A slot can have no animation or no pathway. The number stays reserved for it |
| Interiors | An interior, a plan or a section (§15.32) has its own slot |
| Links | Neighbouring diagrams, entrances and addresses refer to the slot number, never to a file name |
| Register | One list holds each number, its place name and its state: planned, live or retired |

### §15.37 Scale and compass

Every diagram always shows a scale and a compass.

| Item | Rule |
| :-- | :-- |
| Where | In the corners of the diagram box, clear of the record cards |
| Drawn by | The page, over the drawing. No drawing file includes them |
| Scale | A bar with a round figure in metres or kilometres, which changes as the visitor zooms |
| Source of the scale | Each slot (§15.36) records how far one drawing unit is in real distance |
| Depth | The bar is true at the depth of the current record |
| Unknown size | Where the size rests on inference, the bar is marked "approx." |
| Compass | Points to true north, and turns with the four views of §15.13 |
| Look | Ink with a paper edge. Quieter than the pathway |
| Always on | At every level of §15.12, inside and outside, while exploring and in print |
| Access | The text description (§15.35) states the scale and the direction of view |
