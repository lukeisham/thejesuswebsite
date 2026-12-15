## Validation: Replace the five site maps with the redrawn maps
**Plan:** redrawn-maps-replace-old.md
**Date:** 2026-12-15

### Manual checks
- [ ] Open `/evidence/maps/galilee.html`, `judea.html`, `jerusalem.html`, `levant.html` and `roman-empire.html` on the live site after a hard reload. Each shows the new detailed art, and the page loads the image with the new `?v=` (galilee 4, judea 4, jerusalem 7, levant 4, roman-empire 4).
- [ ] On each of the five pages, every evidence pin sits on its place, as on the old map. No pin sits in the sea or outside the frame.
- [ ] Open each zoom page (for example `/evidence/maps/galilee/zoom-galilee.html`). The new art fills the view, and labels stay readable when you zoom in.
- [ ] Look at the Roman map at about 1000 px wide. City names, province names and sea names are readable, and no label crosses another.
- [ ] Look at the Jerusalem map. The attribution line for OpenBible.info (CC BY 4.0) is still on the map.
- [ ] In a narrow window (about 375 px wide), each map scales down with `width: 100%` and keeps its shape.
- [ ] The browser console shows no errors on any of the five map pages.
- [ ] `curl -sI https://thejesuswebsite.org/assets/images/maps/roman-empire.svg` shows a size near 181 KB and not the old 111 KB. Wait 60 seconds after the deploy if `cf-cache-status` shows a stale copy.

### Code-review checks
- [ ] MIG-1, MIG-3, MIG-5 — `057_map_image_cache_bust_v4.sql`: next number, `UPDATE` only (safe to run twice), header gives the why, what and the run command
- [ ] MIG-2 — migration `048_map_image_cache_bust_v3.sql` and all earlier migrations are unchanged
- [ ] MIG-4 — `database/schema.sql` seed `?v=` values equal the latest migration for all five maps
- [ ] SVG-1, SVG-2 — each of the five SVGs has `viewBox` equal to the file it replaced (900x1000, 900x1000, 1000x1000, 900x1000, 1200x700) and parses as XML
- [ ] SVG-6 — no inline colour outside the shared palette in `setup/STYLE_GUIDE/` for maps
- [ ] SR-3 — the commit message states the size increase; `roman-empire.svg` and `levant.svg` have no `<metadata>` block
- [ ] CORE-2 — `jerusalem.svg` no longer says "draft for review, not on the live site"
- [ ] AG-4 — `api/tests/guide-maps.test.js`: only `MAP_STAMPS` values changed, and no assertion was loosened
- [ ] Touch rule + CORE-5 — `frontend/assets/images/maps/galilee.svg`, `judea.svg`, `jerusalem.svg`, `levant.svg`, `roman-empire.svg`: comments give the why and the sources, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-maps.test.js`: fails with the rule, file, line and guide path when an SVG changes without a new `?v=`
- [ ] Touch rule + CORE-5 — `database/schema.sql`: comments give the why and the links, the guide matches the file
- [ ] `git status` before the push shows `new_maps/` as untracked and not staged

## Validation: Retire the map generator and the map checker
**Plan:** retire-map-generator.md
**Date:** 2026-12-15

### Manual checks
- [ ] Run `ls api/scripts` — there is no `generate-maps` and no `check-maps` folder.
- [ ] Run `git grep -n "generate-maps\|check-maps"` — the only hits are old migrations `014`, `015` and `048`.
- [ ] In a throwaway clone, stage a map SVG with a wrong `viewBox`. The commit is blocked, and the message does not tell you to run the generator.
- [ ] In the same clone, stage a map SVG with the right `viewBox`. The commit passes the map check.
- [ ] Open each of the five map pages on the local server. The image loads and the pins show (no change from the first plan).
- [ ] `node setup/scripts/guide-drift.js` lists `maps.md` and `modules.json` as CHANGED, and nothing else is newly CHANGED. Luke reviews it.

### Code-review checks
- [ ] CORE-3, MOD-6 — `setup/ARCHITECTURE/modules.json` no longer lists the two deleted folders, and `guide-modules.test.js` passes
- [ ] CORE-3 — `setup/ARCHITECTURE/maps.md`: no Receives row for the reference file, no Uses row for Natural Earth, row 2 is the viewBox rule, row numbers are unchanged
- [ ] CORE-6 — `maps.md` purpose statement is 40 words or fewer
- [ ] JS-7 — `MAP_VIEWBOXES` in `api/lib/map-geo.js` has JSDoc for its type
- [ ] Touch rule + CORE-5 — `api/lib/map-geo.js`, `api/tests/map-geo.test.js`, `.githooks/pre-commit`, `api/tests/rules-comments.test.js`: comments give the why and the links, no word about the generator is left
- [ ] AG-4 — three test files are deleted only because their subjects are deleted, and no other assertion was loosened
- [ ] TEST-10 — `api/tests/guide-maps.test.js` row 2: fails with the rule, file, line and guide path when one `viewBox` is changed, and finds five SVGs
- [ ] CORE-4 — `setup/Decisions_log.md`: one new row (D-126), Luke's choice named, option A listed as rejected
- [ ] MIG-2 — migrations `014`, `015` and `048` are unchanged
