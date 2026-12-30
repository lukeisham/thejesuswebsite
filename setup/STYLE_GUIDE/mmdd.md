# Depth Diagrams and the Flow Line

Keeps every depth diagram and journey line looking like one work, so that a diagram added months later still belongs with the first.

_Part of the [Style Guide](INDEX.md) — §15: the Pathways diagrams._

---

## §15 Depth Diagrams

This section holds only what is needed to make the images and the animations. How the page behaves belongs to the MMDD module. Missing numbers are retired and are not used again.

A diagram is an engraved and coloured drawing with one lamplit journey line over it. The drawing is full of natural colour and has nothing neon or modern, so that the lamplit line stands in stark contrast to it. The page around the box keeps the site's light look.

The overall style is semi-realistic, with a beautiful precision. It is a delight to look at and to move through. Every other rule in this section serves this aim.

| Quality | Means |
| :-- | :-- |
| Semi-realistic | True proportion, structure, light and material, in a manner that is plainly drawn and never like a photograph |
| Precise | Each line and shape is deliberate and sits true, at every zoom |
| Beautiful | Calm, balanced compositions that reward a long look |
| Easy to move through | The eye finds the next place at once, and levels and views agree, so that no move confuses |

The drawing, the animation and the pathway are separate but related, so that each is easier to create and to stitch together.

| Part | Holds | Never holds |
| :-- | :-- | :-- |
| Diagram | The drawing of terrain, places, people and details | Movement, or the pathway |
| Animation | Weather, darkness, time of day and other effects (§15.24, §15.25) | Parts of the drawing |
| Pathway | The lamplight: journey line, glow, ink edge and lamp pool (§15.4) | Parts of the drawing |

| How they relate | Rule |
| :-- | :-- |
| Position | All three use the same ground plan and coordinates, so they line up at every zoom and view |
| Creation | Each can be made or changed without redrawing the others |
| Stitching | Neighbouring diagrams join edge to edge into one place. Animation and pathway run across the joins without a seam |

| Subsection | Covers |
| :-- | :-- |
| §15.1 | Layers and depth cues |
| §15.2 | Artwork style names |
| §15.3 | Record cards |
| §15.4 | Flow line |
| §15.9 | Adding a diagram |
| §15.10 | Line, tone and colour |
| §15.11 | People |
| §15.12 | Zoom range and detail levels |
| §15.13 | Four views |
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
| §15.27 | Small details |
| §15.29 | Palette |
| §15.30 | Styles, views and limits for the engraved look |
| §15.32 | Interiors, plans and sections |
| §15.33 | Stitching neighbouring diagrams |
| §15.34 | Evidence and imagination |
| §15.35 | Readable images |
| §15.36 | Slot numbers |
| §15.37 | Scale and compass |
| §15.38 | Viewpoint |
| §15.39 | Template for Jesus |
| §15.40 | Miracles |
| §15.41 | Suffering |
| §15.42 | Sun and shadows |
| §15.43 | Night, twilight and storm variations |
| §15.44 | Figure test at Witness |
| §15.45 | Content by level |
| §15.46 | Architecture by region |
| §15.47 | Jerusalem |
| §15.48 | Rome |
| §15.49 | Close-ups |
| §15.50 | Focus points |
| §15.51 | Variety in towns |
| §15.52 | Reference drawings |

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

| Item | Rule |
| :-- | :-- |
| People and animals | The line passes beside them at Flick and Witness, and never over them. Place them clear of its course, ink edge and glow included. On a narrow road the line keeps to one side and they keep to the other |
| Lamp pool width | Clear for 120 units on each side of the line, then an even fade to the full veil at 200 units |
| Lamp pool reach | Every main character is in the clear part. Widen the pool there if the line does not pass close enough |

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
| Form | Every object is a solid with depth, drawn from its true shape. Never a flat box or outline with lines laid on top |
| Direction of lines | Lines follow the surface: down a slope, along the folds of cloth, round a column, across a wall |
| Weight of lines | Each line swells in the middle and thins at its ends. Lines stand close in shade and far apart in light, and bright surfaces stay bare |
| Tone | From the form, and from how near other surfaces are, so that corners and joins darken softly |
| Edges | Slightly uneven, as cut or built by hand. No ruled edges and no repeated copies |
| Sharpness | Crisp at any size, for a single building and for a whole city |
| Distance | Soft watercolour for distant features |
| Colour | Plentiful, across the whole drawing, in the earth, plant, stone, sea and dye colours of the period. No neon or modern colours |

### §15.11 People

People are drawn with a fine, exact line. Posture and warmth follow Rembrandt's drawings of the road to Emmaus. Each drawing is original, not a copy of one of his.

| Item | Rule |
| :-- | :-- |
| Line | A fine, exact pen line in brown ink, as precise as the drawing around it |
| Tone | A light brown wash |
| Character | Posture and gait carry the figure, with cloaks and staffs where they fit |
| Faces | Hard to discern at every zoom, close-ups included |

### §15.12 Zoom range and detail levels

A diagram drawing serves four named levels, from farthest to closest, and is drawn for no closer view than Witness. A fifth level, Close-ups, uses its own flat drawings (§15.49).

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
| Purpose | The four drawings read as one place turned, so they match in scale, line and tone |
| Agreement | All four show one ground plan, so that each object stays in its true place |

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
| Manner | The fine line and wash of §15.11, with posture carrying the animal |
| Scale | True to the figures beside them |
| Use | Where daily life or a source calls for them, not as decoration. Horses mostly with soldiers and officials |

### §15.20 Main characters, other figures and crowds

A main character is a person the record is about. Every other person is a supporting figure or part of a crowd.

| Kind | Rule |
| :-- | :-- |
| Main character | The firmest line and the clearest pose, with open space around the figure. One garment tone that stays the same in all views and diagrams. No halo, glow or larger size |
| Supporting figure | A role shown by posture, dress or tool, such as soldier, fisher, merchant or priest. Lighter line than a main character |
| Crowd | A few drawn figures at the front, then heads and shoulders, then light strokes and wash. Never one figure repeated in a visible pattern |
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

Each effect also has a still form that reads on its own. Make effects with CSS and SVG only, moving `transform` and `opacity` where possible, with no live blur or turbulence filter on a moving part.

### §15.25 Time of day

One drawing serves every time of day. The time is an overlay of colour, with shadows that follow §15.42. The hatching of the drawing gives form and texture, and does not fix the direction of the sun. Day is the standard.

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
| Washes | Cover most of the drawing. See-through, so that hatching and paper show |
| Under a wash | Each object has a solid paper shape under its wash, so that it hides what stands behind it |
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

### §15.32 Interiors, plans and sections

| Kind | Use | Treatment |
| :-- | :-- | :-- |
| Reconstruction | The standard view of a place | Ink edge |
| Interior | A separate inside diagram, drawn as a cutaway: the roof is cut away and the near walls are cut low | Lamp pool |
| Plan | Where the layout of a building or city explains the record | Ink edge |
| Section | Where height, floors or what lies below ground explain the record | Ink edge |

An interior shares the walls, doors and windows of its outside diagram.

| Cutaway | Rule |
| :-- | :-- |
| Angle | The building stands about 30 degrees off the line of view, in its ground plan, so that two far walls meet in a corner and give depth. Never straight on |
| Walls | The two far walls stand full height. The two near walls are cut to about knee height. Each view of §15.13 cuts the walls nearest to it |
| Cut faces | Dense cross-hatching (§15.16) and a heavier outline |
| What was removed | Shown by what is left, such as sawn roof beams on a far wall |
| Sight lines | No column, wall or person hides a main character, and the way in from the door stays open |

| Room smaller than its tile | Rule |
| :-- | :-- |
| Size | True to the scale of the figures. Never enlarge a room or its people to fill the tile |
| Place | Near the middle of the tile, with the way to its door in view |
| Around it | The true surroundings of its outside diagram, such as ground, paths, yard walls and nearby houses. Lighter line and fewer details than the room |

### §15.33 Stitching neighbouring diagrams

| Must match at the joined edge | Rule |
| :-- | :-- |
| Terrain | Same height and slope, so that hills, valleys and water run on |
| Lines | Roads, walls and coasts meet end to end |
| Scale | One scale for both |
| Tone | Same hatching weight and washes. No frame or border |
| Views | All four views of both diagrams join |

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
| Sources | Each diagram has a short note that names its sources |
| Faces and likeness | No drawing claims to show how a person looked |
| Invented places | Where the place, plan or view is invented, the source note says so, and names the real sites or building types that it follows |

### §15.35 Readable images

| Item | Rule |
| :-- | :-- |
| Description | Each diagram has a short text that says what the place is and where the main things are. Each view adds its direction |
| Contrast | Text at least 4.5 to 1, and lines that carry meaning at least 3 to 1 (§11.1) |
| Colour | Never the only signal |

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
| Unknown size | Where the size rests on inference, the bar is marked "approx." |
| Compass | Points to true north, and turns with the four views of §15.13 |
| Look | Ink with a paper edge. Quieter than the pathway |
| Always on | At every level of §15.12, inside and outside, while exploring and in print |

### §15.38 Viewpoint

| Level | Viewpoint |
| :-- | :-- |
| Atlas, Survey and Flick | High slanted view, so that the texture of the terrain shows |
| Witness | Lower slanted view, from above people's heads and below the height of the roofs, so that a view into a cutaway never meets a roof |

All four views of §15.13 use the same angle and height at each level.

### §15.39 Template for Jesus

Every drawing of the adult Jesus starts from this template, so that a visitor knows him in any diagram. He never has a halo, a glow or a larger size.

| Feature | Template |
| :-- | :-- |
| Person | A Jewish man of first-century Galilee, about thirty, with olive-brown skin |
| Build | Average height, lean, a walker's and craftsman's frame |
| Head | Dark hair to near the shoulders, full short beard. Face hard to discern |
| Tunic | Plain undyed off-white, in one piece without a seam |
| Mantle | Undyed off-white wool, slightly darker than the tunic, with fringes at the corners |
| Colour | Tunic `#e8dfc8`, mantle `#d6c7a4`. No other figure wears this pair |
| Belt and feet | A simple cloth or leather belt, plain sandals |
| Line | The firmest figure line in the scene, with open space around him |
| Carries | Nothing, unless the record says so |

| Pose | Use |
| :-- | :-- |
| Walking | On the road, a step ahead of or among companions |
| Seated | Teaching, with listeners below or around |
| Reaching | Healing, with a hand on or towards the person |
| Kneeling | Prayer |
| At table | Breaking bread |
| Bearing the beam | The way to the cross |

| Occasion | Change to the template |
| :-- | :-- |
| Each pose | Drawn from front, back, left and right for the four views |
| Passion | Clothing as the Gospel account says, under §15.41 |
| After the resurrection | The same figure and colours. Wounds show only where the account shows them |
| Infant and child | Drawn to age, without the adult clothing colours |

### §15.40 Miracles

| Item | Rule |
| :-- | :-- |
| Form | Each miracle is chosen to be a still image or an animation |
| Manner | What a witness would see, in the same line and colour as the rest. No halo or glow |
| Animated | Follows §15.24: an overlay, never part of the drawing, with a still form that reads on its own |

### §15.41 Suffering

Flogging, crucifixion and other suffering are drawn with restraint. Posture, distance and the people who watch carry the weight, with little or no blood. Nothing lingers on a wound.

### §15.42 Sun and shadows

At Survey, Flick and Witness the sun has a true place for the time of day, as seen in the Holy Land. It stays there in all four views of §15.13, so it moves across the screen as the view turns.

| Time | Sun | Shadows |
| :-- | :-- | :-- |
| Morning | Low in the east | Long, falling west |
| Day | High in the south | Short, falling north |
| Twilight | Very low in the west, or just set | Very long, falling east, and soft |
| Night | None. Moon where apt | Faint under the moon. Small pools of light and shadow round lamps and fires |
| Storm | Hidden | Very faint or none |

| Item | Rule |
| :-- | :-- |
| Drawn as | A see-through layer over the drawing, apart from it, for each time and view that a diagram needs |
| Agreement | Every building, tree, wall and figure casts its shadow the same way |
| Hidden shadows | A shadow that falls behind its object stays hidden, as most day shadows do in the south drawing. Never turn the sun to show one |
| Foot shade | A small, soft shade where each figure and object meets the ground, in every view and at every time, so that nothing floats |
| Length | In proportion to the height of the object and to the slope of the ground |
| Interiors | Light comes through doors and windows from the sun's side |
| Atlas | No sun position. Terrain shading stays the same at all times |

### §15.43 Night, twilight and storm variations

Some diagrams need a night, twilight or storm variation. An Atlas diagram never does.

| Item | Rule |
| :-- | :-- |
| Which | Only diagrams whose records call for that time or weather |
| Holds | Sky, colour, shadows and lamps for that variation. The drawing itself is not redrawn |
| Views | Each variation covers all four views |
| Numbers | The slot number with a suffix, such as `0042-V-night`, `0042-V-twilight` and `0042-V-storm` (§15.36) |

### §15.44 Figure test at Witness

Every figure drawn for Witness, the Jesus template (§15.39) included, passes this test before it is used. A figure that fails any line is drawn again, not patched.

| Check | Passes when |
| :-- | :-- |
| Silhouette | Filled solid black, it still reads as a person doing that action |
| Proportion | An adult is about seven heads tall. A child has a larger head for its height |
| Limbs | One head, two arms and two legs, each joined to the body. None missing, extra or merged with an object |
| Joints | Knees, elbows and neck bend the way a body can |
| Hands and feet | Simple shapes of a believable size. A held object sits in the hand |
| Balance | The weight is over the feet, or over what the figure sits or leans on |
| Ground | Feet touch the ground, and the shadow starts at them (§15.42) |
| Scale | Fits through the doors, and matches the other figures at the same depth |
| Dress | Cloth follows the body and matches the period (§15.21 to §15.23) |
| Face | No staring eyes, grin or mask. Hard to discern |
| Views | The same person, pose and dress from all four sides |
| Company | No two neighbours look like copies, and no figure passes through another or through a wall |

| How to test | Rule |
| :-- | :-- |
| Sizes | Look at the largest size a visitor sees (§15.12) and at twice that size |
| Sheet | Put new figures side by side with approved ones |
| Sign-off | A person approves each figure. A drawing tool never approves its own |

### §15.45 Content by level

| Level | Content must match |
| :-- | :-- |
| Atlas | Maps: coasts, rivers, heights, roads and the places of towns |
| Survey | Historical information about the city shown, such as Jerusalem, Cana or Rome: its walls, main buildings, streets and setting at that date |
| Flick and Witness | Poses match the scene as the Bible describes it, or as religious art or Bible illustrations show it |

| Item | Rule |
| :-- | :-- |
| Order for poses | The Bible text first. Art and illustrations fill what the text leaves open, and never contradict it |
| From art, take | Pose, grouping and gesture only. Dress, faces, colour and the lack of haloes follow this section |
| Copying | Draw each figure new. Never trace or copy a work that is still in copyright |
| Sources | The note of §15.34 names the maps, historical sources, passage and artworks used |
| Doubt | Where history does not show a detail, draw it plainly and grade it under §15.34 |

### §15.46 Architecture by region

These notes add to §15.16 and §15.17. They describe the first century unless a row says otherwise.

| Region | Material | Forms |
| :-- | :-- | :-- |
| Galilee, lake shore (Capernaum, Chorazin) | Dark basalt, rough laid, with some plaster | Single-storey houses round shared courtyards, flat earth roofs, outside stairs, jetties and fish pools |
| Galilee, hills (Nazareth, Cana) | Pale limestone and chalk, plaster | Small houses stepped up slopes, some built against caves, cisterns, terraces and presses |
| Jerusalem | Cream limestone, with large margin-dressed blocks on royal and Temple work | The Temple platform, towers, crowded lanes and stairs, larger houses in the upper city, ritual baths and cisterns |
| Judean villages and Bethlehem | Limestone and field stone | Houses with a lower space or cave for animals, walled yards, watchtowers in vineyards |
| Jericho and the Jordan valley | Mud brick on stone footings | Low flat houses, palm groves, channels, and Herodian palaces with pools |
| Desert fortresses (Masada, Machaerus) | Local stone, plaster, painted rooms | Walls on cliff edges, storerooms, great cisterns |
| Coast (Caesarea) | Sandy coastal stone, plastered, with imported marble | A Roman grid, harbour moles, theatre, aqueduct and temple |
| Samaria and the Decapolis | Limestone or basalt | Colonnaded streets, gates, theatres and temples in Greek and Roman manner |
| Egypt | Mud brick for houses, sandstone and limestone for temples | Flat roofs, roof rooms, pylons, canals |
| Asia Minor and Greece | Local stone and marble | Colonnades, market squares, gymnasia, tiled pitched roofs |
| Rome | Tufa, travertine, brick, concrete and marble, red tile | Crowded blocks of several storeys, forums, basilicas, arches and aqueducts |
| Babylon and Persia (Old Testament) | Mud brick, glazed brick, and stone columns in Persia | Thick walls, processional gates, stepped towers, columned halls |

| Item | Rule |
| :-- | :-- |
| Date | Draw only what stood at the date of the record. Rome has no Colosseum in the Gospels, and Jerusalem has no later shrines or walls |
| Mixing | One region's stone, roof and plan do not move to another without evidence |
| Evidence | The excavation reports for a site override this table |

### §15.47 Jerusalem

Jerusalem as it stood about AD 30.

| Feature | Draw |
| :-- | :-- |
| Lie of the land | A city on two ridges. The Kidron valley and the Mount of Olives to the east, the Hinnom valley to the west and south, and a central valley between the Temple and the upper city |
| Temple platform | A vast level platform on high retaining walls, with the Royal Stoa along the south and Solomon's Portico along the east |
| Temple courts | The outer court, a low barrier that Gentiles may not pass, then the Court of Women, the court of Israel and the priests' court with its altar of unhewn stone |
| Sanctuary | A tall pale stone front with gold, facing east |
| Antonia fortress | At the north-west corner of the platform, with towers above the courts |
| Ways up | Southern gates with broad steps, and arched stairs and bridges on the west |
| Herod's palace | On the west side of the upper city, with three great towers beside it |
| Upper city | Larger houses with courtyards and painted rooms |
| Lower city | Dense small houses and stepped streets running south |
| Pools | Bethesda north of the Temple, two basins with five porches. Siloam in the south, with steps into the water |
| Outside the walls | Quarries, gardens and rock-cut tombs. Golgotha lies outside the wall. Monumental tombs stand in the Kidron valley |
| Never | The Dome of the Rock, today's city walls, the present Western Wall plaza, later churches, or the northern third wall, which was begun after AD 41 |

### §15.48 Rome

Rome as it stood from about AD 30 to AD 64, before the great fire. A later record takes its own date.

| Feature | Draw |
| :-- | :-- |
| Lie of the land | Seven hills, the river Tiber with its island and bridges, and the flat Field of Mars |
| Forums | The old Forum with temples, basilicas and the senate house, and the Forum of Augustus with the temple of Mars |
| Hills | The temple of Jupiter on the Capitol, and great houses and imperial palaces on the Palatine |
| Field of Mars | Theatre of Pompey, Theatre of Marcellus, the first Pantheon of Agrippa, the Altar of Peace and the tomb of Augustus |
| Games | The long Circus Maximus below the Palatine |
| Water | Arched aqueducts, fountains and baths. The Aqua Claudia only when the date allows: begun AD 38, finished AD 52 |
| Streets | Narrow and crowded, with shops at street level and blocks of several storeys in brick, timber and concrete |
| Walls and camps | The old city wall, much built over, and the camp of the Praetorian Guard on the north-east |
| Never | The Colosseum, the Arch of Titus, Trajan's column, the domed Pantheon of today, Nero's Golden House before AD 64, the Aurelian walls or any church |

### §15.49 Close-ups

The fifth level. A close-up is a flat two-dimensional vignette of one key object, event, person or miracle, drawn as an etching.

| Subject | Shows |
| :-- | :-- |
| Object | The thing itself, large, with just enough around it to give its size and use |
| Event | The one moment that tells it |
| Person | Head to foot or half length, known by posture, dress and what they hold |
| Miracle | What a witness would see at that moment (§15.40) |

| Item | Rule |
| :-- | :-- |
| Line | Etched line: fine hatching, cross-hatching and stipple in the ink of §15.29, finer than the diagrams |
| Colour | Very subtle: faint, see-through tints from §15.29. The etched line carries the drawing, not the colour |
| Shape | A vignette: the drawing fades into plain paper at its edges, with no frame or hard background |
| Space | One flat view. No four views (§15.13), viewpoint levels (§15.38), scale, compass (§15.37) or sun position (§15.42) |
| Pathway | No lamplight is drawn over a close-up |
| Coverage | Only key subjects have one. There is no close-up of everything |

| Kept from the diagrams | Rule |
| :-- | :-- |
| People | §15.11 and §15.20 to §15.23. Faces stay hard to discern, by turn of head or shadow |
| Jesus | The template of §15.39, with no halo |
| Suffering | §15.41 |
| Evidence | A grade and a source note for each close-up (§15.34), and a description (§15.35) |
| Figure test | §15.44, apart from its view and shadow lines |

| Animation | Rule |
| :-- | :-- |
| Which | Optional, and only where movement adds to the subject |
| Still first | The still etching is complete on its own and is always drawn first |
| Parts | Moving parts are cut as their own layers of the etching. They move by `transform` and `opacity` only |
| Manner | Slow and slight, as §15.24 says. No camera swoop, flashing or sound |

| Number | Rule |
| :-- | :-- |
| Slot | Each close-up has its own slot (§15.36), so that several diagrams can open it |
| Parts | `NNNN-C` is the still etching and `NNNN-A` its animation |

### §15.50 Focus points

A focus point is the thing that the record is about: a person, a group or a building. A visitor finds it at first look.

| Item | Rule |
| :-- | :-- |
| Contrast | Pale against dark, or dark against pale, such as a pale robe on a dark seat |
| Ground around it | Open and calm, with few lines and no loose details |
| Outline | About one and a half times the weight of its neighbours |
| Colour | The strongest garment tone or the clearest pale in the scene. Others near it stay quieter |
| Pose | Reads from its outline alone. People in a group stand apart, so that their shapes do not merge |
| Choice of moment | Where the account gives several moments, draw the one with the clearest outline at that level |
| Flick | Figures carry flat colour and an outline, with no hatching inside them. A rider led on a donkey reads. Two people crouched together do not |
| Number | One for each scene at Flick and Witness. At Survey, the city and its few landmarks |

### §15.51 Variety in towns

A town looks as if it grew over many years. It is never a pattern of one house.

| Item | Rule |
| :-- | :-- |
| Quarters | Parts that differ in density, house size and wealth |
| Landmarks | Three to five places that the eye goes to, such as a hall, a pool, a market or a great house |
| Streets | One main street from the gate, with side lanes that bend with the ground and open into a market or court |
| Houses | Mixed kinds: plain, with a roof room, with a walled court, with a wing, with an outside stair |
| Size and turn | Mixed sizes and heights. Each house turns with the slope and its street, never on a grid unless the city had one |
| Colour | Several plaster, stone and roof tones from §15.29, spread unevenly, with a few cloths and awnings |
| Edge | The town wall follows the ground. Its towers differ in size and shape |
| Green | Single trees and palms in courts and by water |
| Limit | Only kinds and materials that §15.46 gives for the region and date |

### §15.52 Reference drawings

Three approved drawings set the look for every later one. Match their line, tone, colour and depth. They show the drawing only, with no pathway, scale or compass. All are in `setup/STYLE_GUIDE/mmdd-reference/`.

| Level | Drawing | Shows | Source note |
| :-- | :-- | :-- | :-- |
| Survey | [survey-city-on-a-hill.jpg](mmdd-reference/survey-city-on-a-hill.jpg) | Terrain, a varied town, fields and distance | Matthew 5:14. The city is invented, and follows the hill towns of Galilee |
| Flick | [flick-good-samaritan.jpg](mmdd-reference/flick-good-samaritan.jpg) | Rock, a road and small figures | Luke 10:30-34. The road is real. The bend and its hills are invented |
| Witness | [witness-physician-heal-yourself.jpg](mmdd-reference/witness-physician-heal-yourself.jpg) | An angled cutaway, people and the template for Jesus | Luke 4:16-23. Nazareth is real. The hall is invented, and follows Gamla and Magdala |

| File | Job |
| :-- | :-- |
| `engrave.mjs` | Turns a model of solids into washes, engraved lines and outlines |
| `figures.mjs` | People in set poses, and a donkey |
| `survey.mjs`, `flick.mjs`, `witness.mjs` | The model of each scene. `node setup/STYLE_GUIDE/mmdd-reference/survey.mjs <folder>` writes its drawing as an SVG |
