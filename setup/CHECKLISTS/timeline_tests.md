## Validation: Timeline Dense Periods
**Plan:** timeline-dense-periods.md
**Date:** 2026-12-15

### Manual checks
- [ ] A period with more than 10 nodes is wider and shows columns of 10; no dot leaves the canvas
- [ ] A period with 10 or fewer nodes looks as it did before
- [ ] Zoomed out, a stack shows at most 8 dots and the full count
- [ ] At 3x, dense periods show one-line titles
- [ ] Era bars, era markers and era chips line up with the wide periods
- [ ] Drag-pan to the far end draws each period, with no blank area
- [ ] Tab moves through dots into periods that were not drawn
- [ ] The era filter stays on after a pan
- [ ] At 375 px wide, a dense period scrolls vertically
- [ ] In the admin editor, a node in a wide period drags past the old limit and stays in its period
- [ ] A node saved before the release sits at the same spot in its period

### Code-review checks
- [ ] SR-4 — no file outside `period-layout.js` computes a period position
- [ ] MOD-2 — `timeline-bridge.js` holds only imports and assignments
- [ ] SR-3 — the renderer writes all classes before it reads a size
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/timeline-offsets.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/tests/timeline-offsets.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/cluster-placement.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/cluster-labels.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/cluster-label-layout.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/tests/cluster-label-layout.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/timeline-zoom-stacks.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/tests/timeline-zoom-stacks.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-geometry.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/evidence.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/evidence.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-era-heading-placement.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-era-heading-placement.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-transform.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-transform.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-zoom.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-zoom.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-render.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-nav.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-interactions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-keyboard.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-stacks.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/cluster-logic-bridge/timeline-bridge.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/tests/cluster-logic-bridges.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-geometry.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-axis.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-transform.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/tests/timeline-transform.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-zoom.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-events.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-node-drag.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-node-bounds.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/tests/admin-timeline.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/tests/admin-timeline-node-drag.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/tests/admin-timeline-node-bounds.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/timeline.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/visual-placement.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/components.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/guide-timeline.test.js`: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-timeline.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
