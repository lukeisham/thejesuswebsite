## Validation: Timeline CSS Tokens
**Plan:** timeline-css-tokens.md
**Date:** 2026-10-21

### Manual checks
- [ ] Public timeline (`/evidence/timeline/`) at desktop width: dots, labels, stacks, era headings and the detail panel look exactly as before the change.
- [ ] Public timeline at 375px width: the vertical layout, the mobile label width and font size, and the era markers look as before.
- [ ] Print preview of the timeline: same result as before the change.
- [ ] Admin timeline editor (`/admin/diagrams/timeline.html`, passkey sign-in): toolbar, controls, panel and form, era filter, dot drag ring and era headings look as before.
- [ ] Computed-value script from Tier 1: every swapped declaration resolves to the literal it replaced.

### Code-review checks
- [ ] CSS-2 — no literal font-weight, z-index, opacity or non-hairline size is left in the timeline stylesheets (guide row 12).
- [ ] CSS-3 — `@media` conditions are unchanged and still equal the documented `--bp-*` values.
- [ ] CSS-5 — no selector changed, no `!important` added.
- [ ] CSS-6 — the new token groups in each `variables.css` sit under section headings.
- [ ] No admin token reuses a frontend name with a different value.
- [ ] Touch rule + CORE-5 — `frontend/assets/css/base/variables.css`: comments give the why and name the JS constant behind each shared token; `timeline.md` matches.
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-base/variables.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-tokens.css`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline.css`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-dots.css`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-stacks.css`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-labels.css`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-responsive.css`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-detail-panel.css`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/components/timeline-era-headings.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-canvas.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-controls.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-dots.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-era-filter.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-era-headings.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-node-drag.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-panel-form.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-panel.css`
- [ ] Touch rule + CORE-5 — `admin/assets/css/admin-diagrams/timeline-toolbar.css`
- [ ] Touch rule + CORE-5 + CORE-6 — `setup/ARCHITECTURE/timeline.md`: rows 10–12 present, purpose 40 words or fewer, guide test named next to the rows.
- [ ] Touch rule — `setup/STYLE_GUIDE/foundations.md` and `setup/STYLE_GUIDE/components.md`: every new token is named with its value and use.
- [ ] TEST-10 — `api/tests/guide-timeline.test.js`: rows 10–12 fail with the rule, file, line and guide path; the row-12 allowed list names each exception with a reason and fails on a missing file.

## Validation: Page preloads
**Plan:** page-preloads.md
**Date:** 2026-10-23

### Manual checks
- [ ] The spike result is written down: which `crossorigin` and header choice gives one request for a preloaded read.
- [ ] `curl -s https://thejesuswebsite.org/contextual-essays/census-of-quirinius` shows a `<!-- modulepreload -->` block whose addresses end in `?v=<commit>`, and one `rel="preload" as="fetch"` for `/api/essays/census-of-quirinius`.
- [ ] A Lighthouse report of that page lists `/api/essays/census-of-quirinius` once, and it starts before 500 ms.
- [ ] No module address appears twice in that report's network requests.
- [ ] The essay page, an evidence page and a list page look the same as before (text, picture, layout).
- [ ] The `Performance check` workflow reports each page. The essay page LCP is lower than 2970 ms, and the list page is under 2500 ms.
- [ ] A page published after the deploy (admin publish) has the same preload tags.

### Code-review checks
- [ ] JS-8 — no committed HTML holds a `<!-- modulepreload -->` block, and no build tool was added.
- [ ] SR-4 — `preload-modules.js` imports `listFiles`, `isExternal` and `JS_IMPORT_RE` from `version-assets.js`, and copies none of them.
- [ ] JS-2 — a missing import and a page without `</head>` name the file in the message.
- [ ] HTML-6 — the slug in the preload address is passed through `encodeURIComponent` and the shared `escapeHTML()`.
- [ ] TEST-9 — the generator comment and the guide test say that the address mirrors `api.js`.
- [ ] Touch rule + CORE-5 — `api/scripts/version-assets.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/package.json`: the new script follows its neighbours
- [ ] Touch rule + CORE-5 — `deploy.sh`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/services/page-generator.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/page-generator.test.js`: comments give the why and the links
- [ ] Touch rule + CORE-5 — `api/tests/guide-deployment.test.js`, `api/tests/guide-publishing-pipeline.test.js`, `api/tests/guide-performance-and-caching.test.js`: comments give the why and the links
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/deployment.md`, `publishing-pipeline.md`, `performance-and-caching.md`: purpose statement 40 words or fewer, numbered headings, citations of old headings fixed
- [ ] TEST-10 — the three guide test files fail with the rule, file, line and guide path; exceptions are named with a reason
- [ ] CORE-4 — row D-073 exists in `setup/Decisions_log.md`, one table row

## Validation: Module preload scope
**Plan:** module-preload-scope.md
**Date:** 2026-10-23

### Manual checks
- [ ] The measurement table has a median LCP, FCP and score, with and without the preload, for each of the nine pages of `PAGES`.
- [ ] `curl -s https://thejesuswebsite.org/evidence/timeline/` shows no `<!-- modulepreload -->` block.
- [ ] `curl -s https://thejesuswebsite.org/contextual-essays/census-of-quirinius` still shows the block and the `rel="preload" as="fetch"` tag.
- [ ] The `Performance check` run after the deploy: timeline score is 90 or more, no page is more than 150 ms of LCP worse than run `39893165161`, and the essay LCP is not above 2794 ms.
- [ ] The essay, evidence detail and list pages look and behave the same as before.

### Code-review checks
- [ ] CORE-4 — the new row amends D-073, and the D-073 Status cell uses the set wording.
- [ ] TEST-9 — the guide test reads `PRELOAD_PAGES` from the script, and keeps no copy of it.
- [ ] AG-1 — no HTML page was edited.
- [ ] Touch rule + CORE-5 — `api/scripts/preload-modules.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/preload-modules.test.js`: comments give the why and the links
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/performance-and-caching.md`: purpose statement 40 words or fewer, numbered headings, the rows from other plans kept
- [ ] TEST-10 — `api/tests/guide-performance-and-caching.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Evidence picture layout shift
**Plan:** evidence-picture-layout-shift.md
**Date:** 2026-11-02

### Manual checks
- [ ] On `https://thejesuswebsite.org/evidence/the-logos` at 412 px, the layout shift entries add up to 0.1 or less, and the text below the picture does not move when the picture loads.
- [ ] On `https://thejesuswebsite.org/evidence/protoevangelium` (portrait), the unloaded picture box equals the loaded box.
- [ ] At desktop width the loaded picture has the same size and shape as before the change.

### Code-review checks
- [ ] CSS-2, CSS-5 — `figures.css`: no literal size, no `!important`, no extra specificity
- [ ] JS-2 — `figure-orientation.js`: a picture with no stored size still gets its natural size
- [ ] TEST-9 — `figure-orientation.test.js`: it imports the real `classify`
- [ ] Touch rule + CORE-5 — `frontend/assets/css/components/figures.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/utils/figure-orientation.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/figure-orientation.test.js`: comments give the why, no issue number
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/image-display.md`: purpose 40 words or fewer, matches the code

## Validation: Pan and zoom for the timeline, map and arbor
**Plan:** diagram-pan-zoom.md
**Date:** 2026-12-15

### Manual checks
- [ ] Desktop, each of the three views: drag to every edge. Part of the diagram stays in view, and the drag back starts at once
- [ ] Drag that starts on a dot, node or pin: the view moves and nothing opens. A plain click still opens it
- [ ] Zoom buttons: the middle of the view stays in the middle
- [ ] Back to start, `0` and `Home`: each returns the opening view, also on a zoomed map page
- [ ] Keyboard: arrows pan, `+` and `-` zoom, Tab to an off-screen item brings it into view
- [ ] Wheel: a plain wheel scrolls the page; Ctrl or Cmd wheel zooms at the pointer
- [ ] Map: the picture and the pins move together at every zoom
- [ ] Real phone: one-finger drag, two-finger pinch, lift one finger, turn the phone. No jump
- [ ] Real phone: the page still scrolls past the diagram, and the address bar does not move the view
- [ ] Timeline: era chips, stacks, heading band and detail panel still work

### Code-review checks
- [ ] SR-4 — no second copy of drag, clamp or zoom code under `timeline/`, `arbor/` or `maps/`
- [ ] MOD-8 — `pan-zoom.js` imports nothing from a feature
- [ ] Touch rule + CORE-5 — `frontend/assets/css/base/variables.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-zoom.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-transform.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-nav.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-render.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-interactions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-era-heading-placement.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/timeline-offsets.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/tests/timeline-offsets.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-era-heading-placement.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-zoom.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-transform.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-labels.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/components/timeline-era-headings.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/arbor/arbor-render.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/arbor/arbor-interactions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/arbor/arbor-data.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/arbor/tests/arbor-data.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/arbor.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/arbor.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/maps/maps-interactions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/maps/maps-render.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/maps/tests/maps-keyboard.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/maps/maps-canvas.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/foundations.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/animation.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/components.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/content-patterns.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/early-life.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/galilee-ministry.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/judean-ministry.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/life.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/old-testament.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/passion-week.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/post-passion.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/pre-incarnation.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/[map_key].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/galilee.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/galilee/zoom-galilee.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/jerusalem.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/jerusalem/zoom-jerusalem.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/judea.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/judea/zoom-judea.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/levant.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/levant/zoom-levant.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/roman-empire.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/roman-empire/zoom-roman-empire.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/modules.json`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/guide-timeline.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/Website_guide.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/INDEX.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/timeline.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/arbor.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/maps.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/visual-placement.md`: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-gestures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-timeline.test.js`: row 8 fails when a width switch comes back

## Validation: Map tooltip position
**Plan:** map-tooltip-position.md
**Date:** 2026-12-15

### Manual checks
- [ ] Desktop, one map page: hover a pin near the middle. The tooltip shows within a pin width of the pin
- [ ] Hover a pin at the right edge, then at the bottom edge, with the page scrolled down. The tooltip flips and stays inside the window
- [ ] Open a second map page (a zoom page, for example `/evidence/maps/jerusalem/zoom-jerusalem.html`). The tooltip behaves the same
- [ ] Real phone: touch and hold a pin. The tooltip shows next to the pin, not in a corner. It hides when you lift or drag

### Code-review checks
- [ ] JS-2 — `maps-tooltip-position.js`: an event with no point warns and does not set `NaN`
- [ ] JS-7 — `maps-tooltip-position.js`: each export has `@param` and `@returns`
- [ ] TEST-9 — `maps-tooltip-position.test.js`: imports the real module
- [ ] AG-1 — `maps-interactions.js`: pan, zoom and keyboard code is unchanged
- [ ] Touch rule + CORE-5 — `frontend/assets/js/maps/maps-interactions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/maps/maps-render.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/components.md`: purpose statement in its cap, the Tooltip row matches the code
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/maps.md`: row 6 matches the code
- [ ] Touch rule + CORE-5 — `api/tests/guide-maps.test.js`: comments give the why and the links
- [ ] TEST-10 — `api/tests/guide-maps.test.js`: row 6 fails with the rule, file, line and guide path, and each scan finds all 11 pages

---

## Validation: WYSIWYG formatting replaces markdown (public rendering and print)
**Plan:** wysiwyg-formatting-replaces-markdown.md
**Date:** 2026-12-20

### Manual checks
- [ ] **DEFERRED** (Luke, 21 Dec 2026) — View an essay, response, historiography, blog, challenge and evidence record publicly: headings, lists, block quote, table, figure with caption/alt/credit, pull quote, citations, footnotes and identifier badges render as authored
- [ ] **DEFERRED** (Luke, 21 Dec 2026) — No body renders through a markdown path: each detail page renders its document direct through `renderRichText`, and no page loads a markdown or marker renderer
- [ ] **DEFERRED** (Luke, 21 Dec 2026) — Evidence page: figure nodes appear in the Pictures section in the standard box, aligned figures keep their float, and numbering runs with the primary picture
- [ ] **DEFERRED** (Luke, 21 Dec 2026) — Blog post: citations show parenthetically, pull quote and click-to-play video work, and nothing is requested from YouTube before play
- [ ] **DEFERRED** (Luke, 21 Dec 2026) — Print-preview a real essay, response, historiography article and blog post: MLA manuscript style on A4 (double-spaced, centred title, abstract and keywords, unnumbered headings, Works Cited, notes after the body), running header and page number where the browser supports them
- [ ] **DEFERRED** (Luke, 21 Dec 2026) — Search and list cards show clean plain text, with no document JSON in snippets or excerpts

### Code-review checks
- [x] Renderer unit suites pass: 48 tests, 48 pass, 0 fail (`rich-text`, `markdown`, `content-markers`, `excerpt`)
- [x] Document, converter and audit unit suites pass: 107 tests, 107 pass, 0 fail (`rich-text-document`, `convert-markdown-to-rich-text`, `check-rich-text`)
- [x] TEST-10 — `api/tests/guide-admin-editor-parts.test.js`, `api/tests/guide-public-text-helpers.test.js` and `api/tests/guide-modules.test.js` run together: 546 tests, 542 pass, 4 fail, the 4 failures being missing Uses rows for the new renderer exports in the essay-and-response, evidence-and-challenge, historiography and news-and-blog page guides, outside this stage's edit list
- [x] JS-6 — no `renderMarkdown` call outside the transition files and no raw-HTML insertion of body text, checked by `api/tests/guide-public-text-helpers.test.js` with fail-proofed scans
- [ ] **DEFERRED** (Luke, 21 Dec 2026) — Guide drift CHANGED items accepted by Luke (`node setup/scripts/guide-drift.js`, no `--accept` by the implementer)

## Validation: Timeline node patterns
**Plan:** timeline-node-patterns.md
**Date:** 2026-12-21

### Manual checks
- [ ] A period with one node shows it on the spine
- [ ] Same-book nodes in one period form a touching column; a second book sits apart below
- [ ] Single same-book nodes in consecutive periods step down
- [x] Dots keep their era colours
- [ ] A dragged node stays where it was dragged
- [x] The editor and the public page show the same shapes for published records

### Code-review checks
- [ ] SR-4 — only `cluster-placement.js` and `period-patterns.js` hold the placement rule
- [ ] JS-7 — new exports carry JSDoc types
- [ ] CSS-2 — no new colour or size literal
- [ ] Touch rule + CORE-5 — `frontend/assets/js/cluster-logic/cluster-placement.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-render.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-timeline/timeline-events.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/tests/admin-timeline.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/base/variables.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline/timeline-dots.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/visual-placement.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/guide-visual-placement.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-visual-placement.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: ESV verses as links only
**Plan:** esv-verse-links-only.md
**Date:** 2026-12-21

### Manual checks
- [x] Each verse shows once, as a link that opens esv.org in a new tab
- [x] Hover and Tab focus show the ESV text with (ESV); Escape closes it
- [ ] With the ESV key wrong or the network off, hover shows no tooltip and one error toast
- [ ] With the network off, a click opens no tab and shows the error toast
- [ ] With www.esv.org blocked, the toast appears and stays until dismissed
- [x] The evidence list: the verse opens esv.org; the rest of the row opens the record
- [ ] On a phone, a tap opens esv.org

### Code-review checks
- [ ] MOD-8 — `ESV verses` is layer 1 and `main.js` imports both scripts
- [ ] CSS-2 — `verse-tooltip.css` uses tokens only
- [ ] JS-6 — passage text goes in by `textContent`; `resource_url` passes `safeHref`
- [ ] Touch rule + CORE-5 — `frontend/assets/js/utils/verse-links.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/base/variables.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/main.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/about.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/collections/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/contextual-essays/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/contextual-essays/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/academic-challenges.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/academic-challenges/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/historiography/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/historiography/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/popular-challenges.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/popular-challenges/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/responses/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/responses/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/debate/wikipedia.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/arbor.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/[map_key].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/galilee.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/galilee/zoom-galilee.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/jerusalem.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/jerusalem/zoom-jerusalem.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/judea.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/judea/zoom-judea.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/levant.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/levant/zoom-levant.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/roman-empire.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/roman-empire/zoom-roman-empire.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/search.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/early-life.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/galilee-ministry.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/judean-ministry.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/life.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/old-testament.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/passion-week.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/post-passion.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/pre-incarnation.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/news-and-blog/blog/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/news-and-blog/blog/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/news-and-blog/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/news-and-blog/news/[slug].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/news-and-blog/news/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/apologetics.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/events.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/external-witnesses.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/internal-witnesses.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/manuscripts.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/miracles.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/objects.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/ot-predictions.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/ot-verses.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/parables.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/people.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/places.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/sermons-and-sayings.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/sites.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/sources.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/world-events.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/evidence-detail.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/tests/evidence-detail.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/evidence-list.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/evidence/evidence-list.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/resources.js`: comments give the why and the links, the guide matches the file


## Validation: Diagram zoom controls in the footer
**Plan:** diagram-zoom-controls-in-footer.md
**Date:** 2026-12-21

### Manual checks
- [x] Desktop: Arbor, a map and the timeline show three buttons in the true middle of the footer, and nothing over the diagram
- [ ] Phone: only Back to start shows, and pinch zooms
- [x] `+` and `-` zoom with focus on the diagram and on a footer button
- [ ] No button shows while loading, on an empty diagram or on "Map not found"
- [ ] Print preview shows no zoom buttons
- [ ] A page without a diagram has an unchanged footer
- [x] A mouse wheel or two-finger swipe moves each diagram up, down and sideways; the page does not scroll
- [ ] With the pointer outside the diagram, the wheel scrolls the page; Ctrl or Cmd wheel still zooms
- [ ] The footer stays at the bottom of the screen on Arbor, Maps and Timeline, on a laptop and a phone
- [ ] The last item of the page and a focused item are not hidden behind the footer
- [ ] The timeline detail panel, a toast and the cookie banner show over the footer

### Code-review checks
- [ ] CSS-2 — `footer.css` uses tokens only
- [ ] JS-2 — `timeline-zoom.js` warns when the slot is missing
- [ ] Touch rule + CORE-5 — `frontend/assets/css/layout/footer.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/arbor.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/[map_key].html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/galilee.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/galilee/zoom-galilee.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/jerusalem.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/jerusalem/zoom-jerusalem.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/judea.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/judea/zoom-judea.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/levant.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/levant/zoom-levant.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/roman-empire.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/maps/roman-empire/zoom-roman-empire.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/early-life.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/galilee-ministry.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/index.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/judean-ministry.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/life.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/old-testament.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/passion-week.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/post-passion.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/evidence/timeline/pre-incarnation.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/diagram-gestures/pan-zoom.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/arbor/arbor-interactions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/maps/maps-interactions.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-zoom.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/timeline-render.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/footer.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/arbor.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/timeline.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/maps/maps-canvas.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/pages/maps/maps-responsive.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/css/base/variables.css`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/diagram-gestures/tests/pan-zoom.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/diagram-gestures/tests/pan-zoom-keyboard.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/assets/js/timeline/tests/timeline-zoom.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/guide-diagram-gestures.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/diagram-gestures.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/arbor.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/public-components.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/foundations.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/components.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/STYLE_GUIDE/content-patterns.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-gestures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Pre-render record pages
**Plan:** prerender-record-pages.md
**Date:** 2026-12-24

### Manual checks
- [ ] `curl -s https://thejesuswebsite.org/evidence/bethlehem-ephrathah` shows "Bethlehem Ephrathah" in the `<h1>`, both verses and the description paragraphs, before any `<script>`.
- [ ] The same page in a browser shows the text at once, then the full record (pictures, links, sources, identifiers), with no text shown twice and no visible jump.
- [ ] A published parable page and a published site page pass the same two checks; the site page shows one current breadcrumb, not two.
- [ ] With the API blocked in DevTools, an evidence page keeps its pre-rendered text and shows an error toast.
- [ ] `cd api && npm run perf:lighthouse && npm run test:perf` passes after deploy, and CLS on `/evidence/the-logos` is no higher than the baseline in the plan's Notes.
- [ ] `https://thejesuswebsite.org/llms.txt` and `/.well-known/llms.txt` carry the same new opening note.

### Code-review checks
- [ ] JS-6, HTML-6 — every value the generator writes into the body goes through `escapeHTML()`.
- [ ] Publishing row 13 — no body text in the generated `<head>`.
- [ ] Deployment row 23 — evidence and sites stay on `PRELOAD_PAGES` only if the re-test shows a 150 ms LCP gain.
- [ ] App law 4 — each record page still has exactly one `<h1>`, in the hidden header.
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-publishing.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: AI highlight
**Plan:** ai-highlight.md
**Date:** 2026-12-28

### Manual checks
- [ ] Record page: five italic words above the date line, no box or border; used ones bold
- [ ] Click a bold word: the word and its parts take one colour; click again clears; refresh clears
- [ ] A marked picture, table and sentence each show the wash; other text stays plain
- [ ] Tab and Enter work on the words; nothing prints
- [ ] About page: definitions and colours, no box or switch
- [ ] Admin: mark and erase a sentence, a picture and a table; marks stay after reload
- [ ] Terminal: `ai-list`, `ai-mark`, `ai-unmark` work; a repeated phrase is refused

### Code-review checks
- [ ] CSS-2 — `ai-highlight.css` files use tokens only
- [ ] JS-6 — `rich-text.js` writes only known use keys into `data-ai`
- [ ] MIG-4 — `schema.sql` matches the migration
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-ai-highlight.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Evidence site map
**Plan:** evidence-site-map.md
**Date:** 2026-12-30

### Manual checks
- [ ] `/evidence/site-map.html` shows the Timeline's eight era headings in order
- [ ] A branch shows two records; `+ N more` shows the rest, `Show less` hides them
- [ ] Each link opens its evidence record
- [ ] At 375px the branches stack and nothing scrolls sideways
- [ ] The evidence list page links to the map

### Code-review checks
- [ ] API-7 — `/site-map` is registered before `/:slug`
- [ ] API-8 — the site map query has a `LIMIT` and returns no draft
- [ ] JS-6 — record titles go in with `textContent`
- [ ] CSS-2 — the new stylesheet uses tokens only
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-evidence-records.test.js`: fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-evidence-and-challenge-pages.test.js`: fails with the rule, file, line and guide path

## Validation: Evidence navigation
**Plan:** evidence-navigation.md
**Date:** 2026-12-31

### Manual checks
- [ ] Evidence in the menu opens the map at `/evidence/`
- [ ] Search in the menu opens Search, with "List · Search" at the top and Search selected
- [ ] List opens the old evidence list; filters, paging and Back work; the menu marks Search
- [ ] The menu reads Diagrams on every page, and the page shows "Arbor · TBC"; TBC is not a link
- [ ] `/evidence/site-map.html` and `/evidence/?gospel_category=miracles` redirect to the right page
- [ ] At 375px the switch fits on one line and nothing scrolls sideways

### Code-review checks
- [ ] CSS-2 — `view-switch.css` uses tokens only
- [ ] SR-4 — the three pages share one switch style
- [ ] CORE-4 — the decisions log has the new row, and D-376 is superseded
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-public-routing.test.js`: fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-deployment.test.js`: fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-style-components.test.js`: fails with the rule, file, line and guide path


## Validation: Evidence record number and PURL
**Plan:** evidence-purl.md
**Date:** 2026-12-31

### Manual checks
- [ ] An evidence page shows "Record number: <number>, PURL: <address>" directly under the Created and Modified line, in the same style
- [ ] The PURL link opens the same record
- [ ] `/id/evidence/862` answers 302, and an unknown number shows the 404 page
- [ ] At 375px the address wraps and nothing scrolls sideways
- [ ] A printed page shows the line
- [ ] The structured data of an evidence page holds `identifier`; an essay page does not

### Code-review checks
- [ ] SR-4 — only `api/lib/evidence-purl.js` builds the address
- [ ] API-5 — a draft answers 404 at its PURL
- [ ] API-7 — the PURL route is registered before the catch-all route
- [ ] JS-6 — the link goes in through `html` and `safeHref()`
- [ ] CSS-2 — `.evidence-record` uses tokens only
- [ ] CORE-4 — the decisions log has the PURL row
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-evidence-records.test.js`: fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-publishing.test.js`: fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-evidence-and-challenge-pages.test.js`: fails with the rule, file, line and guide path
- [ ] TEST-10 — `api/tests/guide-style-foundations.test.js`: fails with the rule, file, line and guide path

## Validation: Diagram classes and layers
**Plan:** diagram-classes-and-layers.md
**Date:** 2027-01-01

### Manual checks
- [ ] Dating diagram: Records and Explain switch off and on; Base stays
- [ ] A label shows on hover, keyboard focus and phone tap; Escape closes it
- [ ] A record element opens its published record
- [ ] Copy image pastes the layers shown, with the right colours, in Chrome and Safari
- [ ] Every fact in the old picture is in the new drawing
- [ ] Jerusalem: four directions, Enclosed and Cutaway, Labels on and off; no label covers another
- [ ] Full screen, print and phone width work on both pages

### Code-review checks
- [ ] CSS-2 — no literal colour in the inline SVG or the diagram stylesheets
- [ ] API-5 — `GET /diagrams/:slug` leaves out unpublished records
- [ ] JS-6 — label text goes in with `textContent`
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Jerusalem visual diagram
**Plan:** diagram-classes-and-layers.md
**Date:** 2027-01-01

### Manual checks
- [ ] Each of the four directions, enclosed and cutaway, shows its picture, and each label points to its place
- [ ] Labels hides and shows the leader lines; zoom and full screen work
- [ ] Copy image, then paste: the paste shows the chosen view with its labels

### Code-review checks
- [ ] TEST-10 — `api/tests/guide-diagram-pictures.test.js` row 7 fails when a view has no picture or label points
