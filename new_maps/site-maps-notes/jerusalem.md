# Map: Jerusalem (map_key jerusalem)

- Page: https://thejesuswebsite.org/evidence/maps/jerusalem.html (zoom /evidence/maps/jerusalem/zoom-jerusalem.html)
- File: frontend/assets/images/maps/jerusalem.svg (19 KB); hand-traced overlay api/scripts/generate-maps/overlays/jerusalem.svg; reference notes api/scripts/generate-maps/reference/README.md
- Region: the city, bbox lon 35.216 to 35.248, lat 31.7625 to 31.7895; viewBox 1000 x 1000 (no coastline data, land fill only)
- Period: "in the time of Jesus · c. AD 30"
- Content: labels TEMPLE MOUNT, UPPER CITY, LOWER CITY, CITY OF DAVID (12px bold district labels), KIDRON VALLEY, HINNOM VALLEY, MOUNT OF OLIVES; hills Mt. of Olives, Western Hill; walls (#8B7D6B 2px), Temple platform (double rect), Antonia, Herod's Palace, Golgotha, Pool of Siloam, Gethsemane, "Bethany ≈ 2.5 km" arrow; "Scale & Sources" legend box top left (300 m / 0.19 mi); attribution "Topography: OpenBible.info (CC BY 4.0) · Plan after Britannica 1911".
- Look: see _shared-style.md

## Matching historical maps
1. Encyclopaedia Britannica 11th ed. (1911), vol. 15, "Jerusalem", Plate I, "Plan of Jerusalem". This is already the site's tracing source (per the repo's reference README).
   - Commons URL as given in the repo README (not opened in this check): https://commons.wikimedia.org/wiki/File:EB1911_-_Plan_of_Jerusalem.jpg
   - Licence: public domain (published 1911).
2. William R. Shepherd, Historical Atlas (1911), "Reference Map of Ancient Palestine", pp. 6-7, with a "Plan of Jerusalem" inset (period of the inset not stated on the index page; check).
   - https://maps.lib.utexas.edu/maps/historical/shepherd_1911/shepherd-c-006-007.jpg (Perry-Castaneda Library)
   - Licence: public domain in the US (1911).
3. Background only: Matthaeus Seutter, "Ierusalem / Jerusalem cum suburbiis, prout tempore Christi floruit" (c. 1745), an imagined plan of the city in Christ's time. https://geodata.lib.berkeley.edu/catalog/stanford-dy941qh5585 (Stanford record says public domain but also lists CC BY-NC 3.0). Not reliable for geometry.

## Notes for the SVG task
- Compare wall lines (First and Second Walls) and Temple platform against the EB1911 plan; the Third Wall (after AD 41) should stay off a c. AD 30 map.
