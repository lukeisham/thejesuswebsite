# Map checker

Keeps the maps true to the geography of AD 30, so a reader is not shown a place, road or name that did not exist then.

## 1. Run

Generate the maps first, so that the images match the configs:

```bash
node api/scripts/generate-maps/index.js
```

Then run the checker. It prints the findings and writes a review sheet, which draws each map with the reference places, tolerance rings and reference roads on top.

```bash
node api/scripts/check-maps/index.js
```

## 2. Inputs

```
map configs ───────┐
map feature file ──┼─> index.js ─> findings (stdout) + review sheet (HTML)
generated SVGs ────┤
reference JSON ────┘
```

| Input | Path |
| :-- | :-- |
| Map configs and feature file | `api/scripts/generate-maps/` |
| Generated SVGs | `frontend/assets/images/maps/` |
| Reference data | `first-century-reference.json` |

The reference data is entered by hand and is approximate. Audit a failure against the cited source before you change a map.

## 3. Checks

| Check | Question it answers |
| :-- | :-- |
| `stretch` | Does the viewBox have the shape of the bbox on the ground? |
| `feature` | Does each label and hill sit at its AD 30 place, on water or land as it should? |
| `road`, `boundary`, `lake` | Does each drawn road, boundary and lake match the reference, and does a road run through the sea? |
| `name` | Is a name from after AD 30 on the map, or is one place spelled two ways? |
| `collision` | Do two labels overlap, or does a label touch the frame? |

The base land and lake data is modern Natural Earth data. A lake drained since AD 30 shows as land, so the `feature` check skips the water test for a reference feature marked `drainedToday`.

## 4. Changes

| Change | Steps |
| :-- | :-- |
| A reference place, road or boundary | Add it to `first-century-reference.json` with its source. The checker needs no code change. |
| A road, boundary or lake on a map | Add it to `ancient-features.geo.json` in lon/lat with the maps that show it. Run the generator, then add the migration that `setup/ARCHITECTURE/performance-and-caching.md` asks for. |
