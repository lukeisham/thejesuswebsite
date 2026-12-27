# Timeline Dates and Shapes Checks

The manual checks show that a reader and an admin see dated headings, shaped dots and every record.

## Validation: Timeline issues, dates and dot shapes
**Plan:** timeline-issues-dates-and-shapes.md
**Date:** 2026-12-27

### Manual checks
- [ ] Public timeline: no Parables box; parable dots sit where they did, as squares
- [ ] Era headings and period names show dates; at 0.3× a date hides before a name does, and nothing overlaps
- [ ] Passion Week period dates run 2 Apr to 9 Apr
- [ ] Miracles are diamonds, teachings squares, people and places white roundels, objects triangles, others circles, all in era colour (roundels excepted); hover ring and glow show on each
- [ ] Print preview keeps the shapes distinct
- [ ] Phone width: swipe scrolls the page, pinch zooms, shapes still tappable
- [ ] Editor: wheel, pinch, arrow keys, `0` and Back to start work; the diagram cannot leave the screen
- [ ] Editor: a dot drag moves the dot only; a background drag moves the view only
- [ ] Editor and public page open with the spine at the same height, same font, category as a badge
- [ ] Editor: drafts are faded and do not widen periods
- [ ] Editor: "Unplaced (n)" lists records; giving one a period draws it and lowers n

### Code-review checks
- [ ] CSS-2 — no literal size or colour in the changed stylesheets
- [ ] JS-6 — the unplaced list puts titles in with `textContent`
- [ ] D-025 — `timeline-bridge.js` holds only imports and `window.Admin*` assignments
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-timeline.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-diagram-gestures.test.js`: the same
