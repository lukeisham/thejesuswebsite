# Site maps

How the five site maps are built and changed, so that any edit keeps the pins in place and every
map keeps the same frame, grid, key, compass, scale and title.

## 1. Where everything lives

| File | Job |
| :-- | :-- |
| `frontend/assets/images/maps/<key>.svg` | One map: hand-drawn art, then the furniture block |
| `api/lib/map-geo.js` | `MAP_BBOXES` (the bounds each map is drawn to) and `MAP_VIEWBOXES` (its size) |
| `api/scripts/map-furniture/map-furniture-config.js` | What each map's furniture says: title, grid spacing, key rows, key corner, sources, `scale` for a map drawn larger than the others, and `print` for a map printed to scale |
| `api/scripts/map-furniture/furniture-symbols.js` | How the furniture looks: palette, lettering, key symbol drawers, north arrow |
| `api/scripts/map-furniture/furniture-scale.js` | Scale-bar maths, from the bounds in `map-geo.js`, and the printed size of a map with `print` |
| `api/scripts/map-furniture/furniture-graticule.js` | Latitude and longitude lines, from the bounds in `map-geo.js` |
| `api/scripts/map-furniture/build-map-furniture.js` | Writes the furniture block into every map SVG |
| `api/scripts/map-places/map-places.js` | The latitude, longitude, source and Pleiades page of every place the art marks and names |
| `api/scripts/map-places/map-areas.js` | The Pleiades page of every region, water, hill and Jerusalem site the maps name |
| `api/scripts/map-places/place-on-map.js` | `npm run maps:place`: where a place goes on each map, and the units per km there |
| `api/scripts/map-places/check-map-places.js` | `npm run maps:check-places`: lists each drawn place that is off its coordinates or has none |
| `api/scripts/map-places/map-position.js` | Latitude and longitude to viewBox units and back, through `map-geo.js` |
| `api/scripts/map-places/read-map-markers.js` | Finds each named dot or ring in a map's art |
| `api/tests/guide-maps.test.js` | Checks the rules in `setup/ARCHITECTURE/maps.md`, rows 2, 3, 4, 8 and 11 |

The map keys are `roman-empire`, `levant`, `judea`, `galilee` and `jerusalem`.

## 2. The parts of a map SVG

Every map SVG has these parts, in this order.

| # | Part | Written by |
| :-- | :-- | :-- |
| 1 | `<svg>` with `viewBox="0 0 W H"` from `MAP_VIEWBOXES`, and `width` and `height` | Hand; never changes without `MAP_VIEWBOXES`. For a map with `print`, the build writes `width` and `height` in mm (section 9) |
| 2 | `<title>` and a header comment: bounds, projection, sources of the art | Hand |
| 3 | `<defs>`: the `parchment-texture` filter, clip paths and patterns the art uses | Hand |
| 4 | The art: land, water, relief, boundaries, roads, places and labels, in named `<g>` layers | Hand |
| 5 | The furniture block, between `<!-- map-furniture:start … -->` and `<!-- map-furniture:end -->`: latitude and longitude lines, frame, key, title cartouche | `build-map-furniture.js` |

The maps are equirectangular, north up. A place at longitude `lon` and latitude `lat` sits at
`x = (lon − lon_min) / (lon_max − lon_min) × W` and `y = (lat_max − lat) / (lat_max − lat_min) × H`,
the same sum `latLngToPercent()` in `map-geo.js` uses for pins.

## 3. The look of the art

New art copies these styles, and the key row that explains it copies them too.

| Feature | Style |
| :-- | :-- |
| Sea or outside land | fill `#F8F5F0` |
| Land | fill `#F1EDE4`; coast stroke `#8B7D6B` 1.5 |
| Lake | fill `#C9D4D8`, stroke `#9FB0B6` 1 |
| River | stroke `#9FB0B6` 1.2, round caps |
| Road | stroke `#A89680` 1.5, dash `6,4` |
| Boundary | stroke `#C4B5A3` 0.8, dash `2,4` |
| Mountain or hill | ellipse, fill `rgba(196,181,163,0.12)`, stroke `#C4B5A3` 0.8, dash `3,2` |
| Lettering | Georgia, `'Times New Roman'`, serif; place names `#5C4E3D`, water names blue-grey italic, regions spaced capitals `#8B7D6B` |

## 4. How to change a map

1. **Art.** Edit the SVG above the furniture block by hand. Keep the `viewBox`, and draw each place
   at the position `npm run maps:place` gives (section 7).
2. **Key.** When the art gains, loses or restyles a symbol, change that map's rows in
   `map-furniture-config.js`. Never edit the furniture block itself: the next build replaces it.
3. **Build.** In `api/`, run `npm run maps:furniture`. It rewrites the block in every SVG and
   stops with a message if a key line is too long for its panel.
4. **Look.** Open the SVG in a browser at about 1000 px wide. Check that the key and the title
   cover no label, place or mountain. If one does, move the key (`key.corner`, `key.width`,
   `key.columns`) or move the label in the art.
5. **Places.** In `api/`, run `npm run maps:check-places`. It names each place drawn off its
   coordinates, and where it belongs.
6. **Cache.** Add a migration that sets a new `?v=` on `maps.image_path` for each changed map,
   and record the new hash and version in `MAP_STAMPS` in `api/tests/guide-maps.test.js`.
7. **Test.** In `api/`, run `node --test tests/guide-maps.test.js`.

## 5. The key

Each key is one panel in one corner of the map, in this order:

| # | Part | Holds |
| :-- | :-- | :-- |
| 1 | Heading | `KEY`, with the north arrow at the right |
| 2 | Rows | One row per symbol the art uses: a sample and what it means |
| 3 | Scale | Bars in km (m for Jerusalem), with the length in miles |
| 4 | Sources | The maps and data the art is drawn after, named briefly, ending with `Credits: About page.`; their full credits are in the `map-sources` section of `frontend/about.html` |

A key row's `symbol.kind` is one of these:

| Kind | Draws | Fields |
| :-- | :-- | :-- |
| `line` | A stroke, with an optional wide `band` under it | `stroke`, `width`, `dash`, `cap`, `band` |
| `area` | A swatch, on an optional `base` fill | `fill`, `fillOpacity`, `base`, `stroke`, `width`, `dash` |
| `hill` | A dashed ellipse | `fill`, `stroke`, `width`, `dash` |
| `point` | Circles drawn one over another | `circles`: each `r`, `fill`, `stroke`, `width`, `dash` |
| `glyph` | A mark the art draws by hand: `cross`, `circled-cross`, `marsh`, `escarpment`, `tower`, `square`, `arrow` | `name`, `stroke`, `width`, `size`, `fill` |
| `lettering` | A sample word in a type style of the art | `sample`, `size`, `fill`, `italic`, `bold`, `spacing` |

A key 340 units wide or more sets its sources beside the scale, so it can sit in a wide, short
strip of the map.

A map drawn larger than the others (Jerusalem at 2000 units a side, Judea at 2000 × 2000, Galilee at
1422 × 2000 and the Levant at 1258 × 2000) sets `scale` in its config. The
build lays its furniture out in a box `scale` times smaller and enlarges the whole block, so its key
and title show at the same size as on the other maps. Its key symbols copy the art's widths divided
by `scale`.

The scale comes from the map's bounds, not from the config. A map stretched to its `viewBox`
measures differently north–south and east–west, and the east–west scale holds only at one
latitude. When the two differ by more than 3%, the key shows a bar for each direction and names
the latitude of the east–west bar.

## 6. The latitude and longitude lines

Each map has lines at whole multiples of its spacing, named at both ends inside the frame. The key and
title cover them. A line is the place to check a drawn position: on these equirectangular maps a
place on a line sits exactly on it.

| Map | Spacing (`graticule.minutes`) |
| :-- | :-- |
| `roman-empire` | 5° |
| `levant` | 1° |
| `judea`, `galilee` | 15′ |
| `jerusalem` | 30″ |

## 7. Placing a place

A map whose `viewBox` is not the shape of its bounds on the ground is stretched east–west, and by
an amount that changes with latitude. On such a map a place drawn by eye, or moved the same number
of units each way, lands in the wrong spot. These tools work every position out from
`MAP_BBOXES`, `MAP_VIEWBOXES` and `latLngToPercent()`, so they follow any change to a map's
bounds, size or projection.

| Task | Run, in `api/` | Gives |
| :-- | :-- | :-- |
| Draw a known place | `npm run maps:place -- Capernaum` | Its `x`, `y` on each map that holds it |
| Draw any point | `npm run maps:place -- 32.8811 35.5750` | The same, for a latitude then a longitude |
| Size a label offset, ring or hill in km | Either of the above | The units per km there, east–west and north–south |
| Check the drawn places | `npm run maps:check-places` | Each place off its coordinates, with where it belongs; exits non-zero |

| Rule | Why |
| :-- | :-- |
| A place the art marks and names has a row in `map-places.js`, added in the same commit | The check fails on a name it has no coordinates for |
| A row's coordinates come from OpenBible.info for a name the Bible uses, and from Pleiades for the rest; `note` gives the reason for any other choice | One source per kind of place, so a new row agrees with the rest |
| A place counts as off when it is more than 3 units and more than 1 km from its coordinates | 3 units is the size of a town dot; 1 km is the spread of an ancient site and its sources |
| The check finds a place as a circle followed, in the same `<g>`, by its name set within four font sizes of it | Region, water and hill labels are not places |
| Each row in `map-places.js`, and each region, water, hill or Jerusalem label in `map-areas.js`, has its Pleiades page (`pleiades`, or `null` with `pleiadesNote` saying why) and `pleiadesMatch`: `sure`, `likely` or `doubtful` | Pleiades is the gazetteer of ancient places, so its ID ties each name to one place that other sites and datasets also cite |
| A new label in `map-areas.js` lists the maps that write it | `api/tests/map-areas.test.js` checks each name against the art of those maps |

## 8. Pins and labels

The art's names and the site's pins are separate records, so a change to one never moves the other.

| Thing | Stored in | Added or moved by |
| :-- | :-- | :-- |
| A name the art writes (map label) | `map_labels` | A migration. The admin Map Labels page edits its names and Pleiades number |
| A pin on an evidence record | `place_pins`, one for each record | The admin Maps Editor: drag a record from the unpinned list, or type its latitude and longitude |

A pin shows on each map chosen for it, and only while its record is in a category that can
have pins: people, places, objects, events, miracles, sermons, aphorisms or discourses. The public map also
needs the record to be published.

## 9. Printing to scale

A map with `print: { paper, ratio }` in its config prints so that 1 mm on paper is `ratio` mm on the
ground. Only Jerusalem has one.

| Part | What the build does |
| :-- | :-- |
| Size | Writes `width` and `height` in mm on the `<svg>` tag: the viewBox times the mm per unit at that ratio, from the average of the north–south and east–west scale, as the single scale bar uses |
| Fit | Stops with a message if that size is larger than the paper inside 10 mm margins, or if the map needs two scale bars, since one ratio cannot hold both ways |
| Key | Adds two lines under the bar: the paper and ratio with metres per mm, and how many mm the bar prints |
| Site | Changes nothing on the page: `.map-image` sets its own width (`setup/ARCHITECTURE/maps.md` row 5) |

| Map | Paper | Ratio | Prints at |
| :-- | :-- | :-- | :-- |
| `jerusalem` | A3 | 1:12,500, 1 mm = 12.5 m | 241 × 241 mm |

To print to scale, open the SVG file itself (`/assets/images/maps/<key>.svg`) and print it at
actual size (100%, not fit to page). A printed map page shrinks the map to the page width.

