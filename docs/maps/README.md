# Site maps

How the five site maps are built and changed, so that any edit keeps the pins in place and every
map keeps the same frame, grid, key, compass, scale and title.

## 1. Where everything lives

| File | Job |
| :-- | :-- |
| `frontend/assets/images/maps/<key>.svg` | One map: hand-drawn art, then the furniture block |
| `api/lib/map-geo.js` | `MAP_BBOXES` (the bounds each map is drawn to) and `MAP_VIEWBOXES` (its size) |
| `api/scripts/map-furniture/map-furniture-config.js` | What each map's furniture says: title, grid spacing, key rows, key corner, sources |
| `api/scripts/map-furniture/furniture-symbols.js` | How the furniture looks: palette, lettering, key symbol drawers, north arrow |
| `api/scripts/map-furniture/furniture-scale.js` | Scale-bar maths, from the bounds in `map-geo.js` |
| `api/scripts/map-furniture/furniture-graticule.js` | Latitude and longitude lines, from the bounds in `map-geo.js` |
| `api/scripts/map-furniture/build-map-furniture.js` | Writes the furniture block into every map SVG |
| `api/tests/guide-maps.test.js` | Checks the rules in `setup/ARCHITECTURE/maps.md`, rows 2, 4 and 8 |

The map keys are `roman-empire`, `levant`, `judea`, `galilee` and `jerusalem`.

## 2. The parts of a map SVG

Every map SVG has these parts, in this order.

| # | Part | Written by |
| :-- | :-- | :-- |
| 1 | `<svg>` with `viewBox="0 0 W H"` from `MAP_VIEWBOXES` | Hand; never changes without `MAP_VIEWBOXES` |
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
   at the position the sum in section 2 gives.
2. **Key.** When the art gains, loses or restyles a symbol, change that map's rows in
   `map-furniture-config.js`. Never edit the furniture block itself: the next build replaces it.
3. **Build.** In `api/`, run `npm run maps:furniture`. It rewrites the block in every SVG and
   stops with a message if a key line is too long for its panel.
4. **Look.** Open the SVG in a browser at about 1000 px wide. Check that the key and the title
   cover no label, place or mountain. If one does, move the key (`key.corner`, `key.width`,
   `key.columns`) or move the label in the art.
5. **Cache.** Add a migration that sets a new `?v=` on `maps.image_path` for each changed map,
   and record the new hash and version in `MAP_STAMPS` in `api/tests/guide-maps.test.js`.
6. **Test.** In `api/`, run `node --test tests/guide-maps.test.js`.

## 5. The key

Each key is one panel in one corner of the map, in this order:

| # | Part | Holds |
| :-- | :-- | :-- |
| 1 | Heading | `KEY`, with the north arrow at the right |
| 2 | Rows | One row per symbol the art uses: a sample and what it means |
| 3 | Scale | Bars in km (m for Jerusalem), with the length in miles |
| 4 | Sources | The maps and data the art is drawn after |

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
