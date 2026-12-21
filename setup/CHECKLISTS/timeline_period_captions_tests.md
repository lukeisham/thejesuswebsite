# Validation: Timeline Period Captions

Checks that the public timeline and the admin editor name the Old Testament periods in the same places (D-150, D-151; `setup/ARCHITECTURE/timeline.md` row 22).

## 1. Automated checks

- [ ] `node --test frontend/assets/js/timeline/tests/timeline-period-captions.test.js` passes.
- [ ] `node --test admin/tests/cluster-logic-bridges.test.js` passes, with `AdminTimelinePeriodCaptions` among the bridge globals.
- [ ] `cd api && node --test tests/guide-timeline.test.js` passes, row 22 included.

## 2. Public timeline

- [ ] Open `/evidence/timeline/` at 1× zoom. Law, History, Psalms 1–41, Psalms 42–150, Isaiah 1–39, Isaiah 40–66, Major Prophets and Minor Prophets show in a strip under the era bar, each centred over its own dot columns.
- [ ] No other era shows a period name.
- [ ] Zoom out until the periods narrow. A name that no longer fits its column hides; no two names overlap.
- [ ] Pan left and right. The names move with their columns and stay one size.

## 3. Admin editor

- [ ] Sign in and open `/admin/diagrams/timeline.html`. The same eight names show in a strip under the era bar, over the same columns as on the public page.
- [ ] Zoom and pan as on the public page. The names hide, show and move the same way.
- [ ] Dragging a node still works where a name sits above it: the strip never catches the pointer.
