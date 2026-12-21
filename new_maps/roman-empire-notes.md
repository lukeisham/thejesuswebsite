# Roman Empire map: redraw notes (2026-12-15)

- Current map: frontend/assets/images/maps/roman-empire.svg in lukeisham/thejesuswebsite (read at commit 2e3c941; the live site itself could not be reached from this session). Nothing in the repo or on the site was changed.
- Source: W. R. Shepherd, Historical Atlas (Henry Holt, 1911), pp. 34-35 "Territorial Expansion of Rome" (UT Austin PCL scan). Plate credited "(c) Velhagen & Klasing"; published 1911 in the US, so public domain in the US.
- Same viewBox (1200 x 700) and bbox (lon -10..45, lat 25..52) as the site map, so pins land in the same place. Coastline, lakes and rivers reused unchanged from the site SVG (Natural Earth).
- Added: Roman provinces c. AD 30 (tint), client kingdoms (hatch: Mauretania, Thrace, Bosporus, Pontus, Lycia, Nabataea, the Herodian tetrarchies of Antipas and Philip), frontier line, province boundaries, 14 roads, 42 cities, province/people labels, Latin sea and river names, 8 mountain ranges, key, source line.
- Province lines and frontiers were drawn from known rivers and landmarks and matched by eye to Shepherd; they are approximate, especially desert edges (Egypt, Cyrenaica, Africa, Syria, Nabataea) and Sinai.
- To rebuild: node source/build.js <site roman-empire.svg> out.svg (data in source/data.js).

## Review, 15 Dec 2026 (Luke asked for a final check of accuracy and legibility)

Checked by script and by eye: every city dot and road point tested against the land polygons; label boxes estimated (Georgia width) and tested for overlaps and for crossing the frame; render viewed at 1000 px wide, about the size the site shows it.

Corrected:
- Taurus range label moved onto the crest (it sat about 0.5° too far north); Cilicia label moved onto the Cilician plain.
- Colchis label moved off the Black Sea onto land; Rhenus label moved onto the Rhine.
- Via Egnatia now ends at Kypsela on the Hebrus, as the real road did (it ran on to Byzantium before).
- Via Aurelia: Cosa moved to its real longitude.
- Via Maris now uses the site's own 17 road points.
- Ctesiphon removed: at 44.6° E it falls just outside the map frame.
- Attribution line moved off the frame lines into the key.
- Eleven label clashes fixed (Athenae/Ephesus/Aegean, Philippi/Macedonia, Tarsus/Cilicia, Damascus/Parthian Empire, Salona and Dyrrachium/Adriatic, Lugdunum/Rhodanus/Narbonensis, Mediolanum/Padus, Tyrrhenian/Sardinia).
- Legibility: smallest text raised (cities 10 px, province, client, river and key text 9–10 px, outside labels 10–11 px), colours darkened slightly, and every label given a thin parchment halo so it reads over roads, rivers and boundaries.

Results: all 41 cities sit on land at their real positions (Carthago and Dyrrachium sit on the coastline itself, under 1 px off); all 14 roads stay on land; no label overlaps left; nothing crosses the frame.

Still approximate: desert edges of the empire, Sinai, the Moesia/Dobruja frontier, and the client parts of Cilicia, which are not drawn separately.
