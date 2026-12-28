# Judea — Grid Reference

Gives editors of this map a shared way to say where a feature sits, so that a position can be named and checked without guesswork.

Admin editor reference grid: 20 columns (A–T) × 20 rows (1–20), each cell = 5% of image width/height.
This grid overlay is admin-only and does not appear on the public site.
`SVG x,y` is the anchor point of the label text in the map art.

SVG viewBox: 2000 × 2000

## 1. Labeled features

| Feature | Type | SVG x,y (px) | Image position (%) | Grid cell |
|---|---|---|---|---|
| MEDITERRANEAN SEA | sea-label | 232.4, 1012.4 | 11.6%, 50.6% | C11 |
| DEAD SEA | sea-label | 1288.8, 1224 | 64.4%, 61.2% | M13 |
| JUDEA | region-label | 800, 1018 | 40.0%, 50.9% | I11 |
| SAMARIA | region-label | 869.4, 282 | 43.5%, 14.1% | I3 |
| IDUMEA | region-label | 780.4, 1458 | 39.0%, 72.9% | H15 |
| Jordan River | river-label | 1312, 458 | 65.6%, 22.9% | N5 |

## 2. Heights

| Feature | Drawn as | Source |
|---|---|---|
| Height tint | A darker wash for each 200 m up; a blue-grey wash below sea level | SRTM 1-arcsecond surface model (NASA, USGS) |
| Height lines | Every 100 m, every 500 m bolder; sea level dashed | SRTM 1-arcsecond surface model |
| Coast, lakes and rivers | Lines and areas; seasonal streams dashed | AWMC geodata (ODbL); each title gives its Pleiades ID |

| Spot height | Height (m) | Latitude, longitude |
|---|---|---|
| Mt. Gerizim | 879 | 32.20014, 35.27347 |
| Mt. Ebal | 949 | 32.23403, 35.27347 |
| Mt. Nebo | 696 | 31.76625, 35.72903 |
| Hebron hills (Halhul) | 1,018 | 31.57847, 35.10514 |
| Baal-hazor | 1,016 | 31.98014, 35.27875 |

## 3. East of the Jordan

| Feature | Drawn as | Source |
|---|---|---|
| Gerasa, Philadelphia | City | Pleiades 678158, 697728 (OpenBible.info for Gerasa) |
| Heshbon, Medeba, Gadora | Town | OpenBible.info (Heshbon, Medeba); Pleiades 697665 (Gadora, the Gadara of Perea) |
| Dibon | Village | OpenBible.info; Pleiades 697654 |
| Roads from Heshbon, Philadelphia, Gerasa and Pella; the King's Highway south from Heshbon | Road | AWMC roads layer, after the Barrington Atlas |
| Perea's eastern border, with the Decapolis and Nabataea | District boundary (approx.) | Josephus, War 3.46-47 |
| PEREA, DECAPOLIS (twice), NABATAEA | Region label | Placed inside each region |
