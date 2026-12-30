## Validation: MMDD fields
**Plan:** mmdd-fields.md
**Date:** 2026-12-27

### Manual checks
- [ ] Evidence edit page shows the MMDD card; a placement and a link stay after reload
- [ ] A second record on a taken point in one subfield is refused
- [ ] `GET /api/evidence/<slug>` shows no MMDD value

### Code-review checks
- [ ] API-5 — both `/mmdd` routes answer 401 with no session
- [ ] Touch rule + CORE-5 — each `modified` file in the plan
- [ ] TEST-10 — `api/tests/guide-mmdd.test.js` fails with rule, file, line and guide path

## Validation: MMDD 2.5D viewer
**Plan:** mmdd-viewer.md
**Date:** 2026-12-28

### Manual checks
- [ ] With the switch off, the public page says it is not available, `/api/mmdd` answers 404 and the sitemap has no entry
- [ ] With the switch on and no placed records, the page says "No diagrams yet"
- [ ] Near layers move more than far layers when the view is dragged, on desktop and phone
- [ ] Next at a fork offers each branch; Back retraces the same way; the browser's Back does too
- [ ] The line flows from parent to child, and stays still with reduced motion on
- [ ] Records that overlap separate, settle, and keep a leader line to their true point
- [ ] A journey into another diagram shows no seam
- [ ] A diagram with no uploaded artwork still shows its records and line
- [ ] An uploaded diagram appears without a deploy and survives the next deploy; a bad file is refused with its reason
- [ ] The editor and the public page show the same view of the same diagram
- [ ] Print shows the view on screen, in Chrome and Safari; no copy button is offered
- [ ] Keyboard only: Tab, Enter, `[`, `]`, arrows, `+`, `-` and `0` work
- [ ] In the MMDD Editor, a dragged record keeps its new point after reload; a taken point is refused
- [ ] A phone stays smooth with 5 diagrams at the shape limit

### Code-review checks
- [ ] API-5 — `GET /mmdd/record/:slug` returns nothing for a draft
- [ ] JS-6 — no artwork value reaches `innerHTML`
- [ ] SR-2 — no new library
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-mmdd.test.js` fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-mmdd-scene.test.js` fails in the same way
- [ ] TEST-10 — `api/tests/guide-mmdd-viewer.test.js` fails in the same way
- [ ] TEST-10 — `api/tests/guide-diagram-gestures.test.js` covers the new page
- [ ] TEST-10 — `api/tests/guide-style-mmdd.test.js` fails in the same way
- [ ] TEST-10 — `api/tests/guide-style-foundations.test.js` names the token file with its reason
- [ ] API-5, TEST-7 — the artwork and visibility writes answer 401 with no session
- [ ] MIG-3, MIG-4 — the migration runs twice; `schema.sql` matches

---

## Validation: MMDD style guide update
**Plan:** mmdd-engraved-views.md
**Date:** 2026-12-28

### Manual checks
- [ ] §15 states each rule in the plan's table, and no longer says that the view never turns.
- [ ] The §15 row in `INDEX.md` names the views and figures.

### Code-review checks
- [ ] CORE-4 — the decisions log has the new entries.
- [ ] Touch rule + CORE-5 — each `modified` file in the plan meets the Core Rules.

## Validation: MMDD drawing compression
**Plan:** mmdd-drawing-compression.md
**Date:** 2026-12-30

### Manual checks
- [ ] Each reference drawing packs, and the script reports no difference
- [ ] A screenshot of the unpacked drawing matches the source SVG with 0 differing pixels
- [ ] Each packed reference drawing uploads in the live editor and survives a deploy
- [ ] A bad or oversize file is refused with its reason
- [ ] On a phone, dragging stays smooth and the drawing turns sharp when it stops
- [ ] During a drag, zoom and journey step, each card stays on its place in the drawing
- [ ] On a slow connection, records and the line show and a step flies before any drawing arrives
- [ ] Moving a card in the editor sends no new drawing request
- [ ] A long drag shows no blank edge that stays after it stops
- [ ] Download gives an `.mmdz` file that uploads again
- [ ] With reduced motion on, nothing moves by itself
- [ ] Print shows a sharp view of what is on screen

### Code-review checks
- [ ] API-5 — the gated drawing routes answer 401 with no session
- [ ] API-5 — the public drawing route answers 404 with the switch off or nothing published
- [ ] JS-6 — the renderer sets listed attributes only, with no `innerHTML`
- [ ] MIG-4 — `schema.sql` holds `mmdd_drawings`
- [ ] TEST-10 — `api/tests/guide-deployment.test.js`: fails when nginx allows less than the stored limit
- [ ] SR-2 — no new dependency
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-mmdd.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-mmdd-scene.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
