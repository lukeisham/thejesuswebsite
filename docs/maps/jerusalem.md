# Jerusalem — Grid Reference

Gives editors of this map a shared way to say where a feature sits, so that a position can be named and checked without guesswork.

Admin editor reference grid: 20 columns (A–T) × 20 rows (1–20), each cell = 5% of image width/height.
This grid overlay is admin-only and does not appear on the public site.
`SVG x,y` is the anchor point of the label text in the map art.

SVG viewBox: 2000 × 2000

## 1. Labeled features

| Feature | Type | SVG x,y | Image position (%) | Grid cell |
|---|---|---|---|---|
| TEMPLE MOUNT | district-label | 1222, 912 | 61.1%, 45.6% | M10 |
| UPPER CITY | district-label | 906, 1144 | 45.3%, 57.2% | J12 |
| LOWER CITY | district-label | 1070, 1328 | 53.5%, 66.4% | K14 |
| CITY OF DAVID | district-label | 1212, 1260 | 60.6%, 63.0% | M13 |
| SECOND QUARTER | district-label | 1020, 784 | 51.0%, 39.2% | K8 |
| KIDRON VALLEY | valley-label | 1544, 472 | 77.2%, 23.6% | P5 |
| VALLEY OF HINNOM (GEHENNA) | valley-label | 840, 1624 | 42.0%, 81.2% | I17 |
| TYROPOEON VALLEY | valley-label | 916, 300 | 45.8%, 15.0% | J4 |
| MOUNT OF OLIVES | hill-label | 1952, 640 | 97.6%, 32.0% | T7 |
| Bezetha | hill-label | 1062, 456 | 53.1%, 22.8% | K5 |
| Mount of Offence | hill-label | 1512, 1524 | 75.6%, 76.2% | P16 |
| En-rogel | water-label | 1197, 1631 | 59.9%, 81.6% | L17 |
| Huldah Gates | site-label | 1228, 1050 | 61.4%, 52.5% | M11 |

## 2. Heights

| Feature | Drawn as | Source |
|---|---|---|
| Height lines | Every 10 m, every 50 m bolder with its height | Ordnance Survey of Jerusalem (Wilson, 1864–65) spot heights, Copernicus GLO-30 between them |
| Spot heights | Dot and height in metres | Ordnance Survey of Jerusalem (Wilson, 1864–65), converted from feet |
| Mount of Olives summit | 812 m, at the east edge (x ≈ 1980) | Ordnance Survey of Jerusalem: summit, 2664.8 ft |
| Hill shading | `#relief-shading`: a JPEG inside the SVG, lit from the north-west with heights × 2.2; the height tint is baked into it | The same surface as the height lines |
| Hachures | `#hachures`: short strokes down the fall line on slopes steeper than about 1 in 8, darker on slopes facing away from the light | The same surface, in the manner of the 1865 survey sheets |
| Shadows | `#temple-shadow`, `#walls-shadow`, `#towers-shadow`: the same shapes offset 4,5 units at 16% | Drawn |

