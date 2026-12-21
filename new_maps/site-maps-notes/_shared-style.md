# Shared look of all five site maps (read first)

Source: repo lukeisham/thejesuswebsite (read 2026-12-14, commit 4c6b24a). Nothing was changed in the repo or on the live site.

All five maps are generated SVGs from `api/scripts/generate-maps/` (svg-builder.js, map-configs.js, overlays/ancient-features.geo.json, data/*.geojson from Natural Earth). Bounding boxes live in `api/lib/map-geo.js`. Projection: equirectangular (plate carree), WGS84, lon/lat -> viewBox linearly. Public SVGs are in `frontend/assets/images/maps/<key>.svg`. Public pages: https://thejesuswebsite.org/evidence/maps/<key>.html (maps are drawn by JavaScript, pins added on top from the evidence table).

## Palette (svg-builder.js, "agreed design, 2026-07-10")
- Background (sea/outside land) #F8F5F0; land #F1EDE4
- Water fill #C9D4D8, water stroke and rivers #9FB0B6 (rivers 1.2px, round caps)
- Coastline stroke #8B7D6B 1.5px; frame double rule #5C4E3D 2px + 0.8px, inset 12px
- Roads #A89680 1.5px dashed 6,4 (Jerusalem walls/roads use 1.8px dash 5,3)
- Boundaries #C4B5A3 0.8px dotted 2,4
- Hills: circle, fill rgba(196,181,163,0.12), stroke #C4B5A3 0.8px dash 3,2; italic Georgia 9px label #8B7A6D above
- Faint parchment texture filter (feTurbulence) defined in <defs>

## Labels (Georgia, 'Times New Roman', serif; centred)
- sea-label: 13px italic, #6B7F8A, letter-spacing 0.3em, UPPERCASE
- region-label: 11px, #8B7D6B, letter-spacing 0.2em, UPPERCASE
- lake-label: 10px italic, #6B8B9A, 0.15em
- river-label: 9px italic, #6B8B9A, 0.1em, rotated along river
- district-label (Jerusalem): 12px bold, #7A6B5D, 0.15em
- valley-label: 10px italic, #7A8B6D; hill-label: 10px italic, #8B7A6D

## Furniture
- Cartouche bottom centre: 380px wide box, rx 4, fill rgba(248,245,240,0.92), stroke #8B7D6B 1px; title Georgia 16px bold #5C4E3D; subtitle "in the time of Jesus · c. AD 30" 9px italic #B8A68E
- Compass top right: circle r30 fill #F1EDE4 stroke #8B7D6B, north arrow #8B7D6B, south arrow #B8A68E, "N" 8px bold
- Optional attribution line 7px italic #B8A68E just below cartouche (Jerusalem only)

## Comparing a redrawn SVG with the original
Use the same viewBox and bbox so pins (stored as % of the image) still land in the right place. Draw the historical map's features (boundaries, roads, towns, terrain) in the palette above.
