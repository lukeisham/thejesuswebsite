# The Levant — Grid Reference

Gives editors of this map a shared way to say where a feature sits, so that a position can be named and checked without guesswork.

Admin editor reference grid: 20 columns (A–T) × 20 rows (1–20), each cell = 5% of image width/height.
This grid overlay is admin-only and does not appear on the public site.
`SVG x,y` is the anchor point of the label text in the map art.

SVG viewBox: 1258 × 2000

## 1. Labeled features

| Feature | Type | SVG x,y (px) | Image position (%) | Grid cell |
|---|---|---|---|---|
| MEDITERRANEAN SEA | sea-label | 268, 1000 | 21.3%, 50.0% | E11 |
| GALILEE | region-label | 686, 982 | 54.5%, 49.1% | K10 |
| SAMARIA | region-label | 650, 1156 | 51.7%, 57.8% | K12 |
| JUDEA | region-label | 634, 1256 | 50.4%, 62.8% | K13 |
| IDUMEA | region-label | 624.8, 1405 | 49.7%, 70.2% | J15 |
| DECAPOLIS | region-label | 874, 1164 | 69.5%, 58.2% | N12 |
| PEREA | region-label | 773.6, 1285 | 61.5%, 64.2% | M13 |
| NABATEA | region-label | 700, 1580 | 55.6%, 79.0% | L16 |
| PHOENICIA | region-label | 740.2, 825 | 58.8%, 41.2% | L9 |
| ITUREA | region-label | 863.8, 705 | 68.7%, 35.2% | N8 |

## 2. Landmarks (hills)

| Landmark | SVG cx,cy (px) | Image position (%) | Grid cell |
|---|---|---|---|
| Mt. Gerizim | 696, 1223.4 | 55.3%, 61.2% | L13 |
| Mt. Ebal | 696, 1183.4 | 55.3%, 59.2% | L12 |

## 3. Villages and other sites

| Part | Drawn as | Source |
|---|---|---|
| Villages and other sites | `#villages` layer: dot r 1.6, name 8.8 units with a pale halo, small enough to read only when zoomed in | Pleiades settlements attested in both the Hellenistic and Roman periods, plus Sepphoris, Gamala, Gischala, Archelais, Phasaelis, Aenon, En-gedi, Gibeon and Apollonia; usual English names where the Bible or Josephus gives one |
| Placement | Each name sits in the first of ten spots round its dot that covers no other name; a place with no free spot is left off | `site-maps/levant/detail-2026-12/lev_detail.py` in the project files |
| Coast, rivers, seasonal streams, smaller lakes | Coast stroke, solid rivers, dashed seasonal streams | AWMC geodata (ODbL); Sea of Galilee, Lake Huleh and Dead Sea shores copied from the Galilee and Judea maps |

