# Resources Module — Validation Checklists

Manual validation checks for the Resources module (public list pages, admin
editors, API). Distinct from automated `.test.js` files, which are created by
each plan's own implementation tasks.

---

## Validation: Resources Module Refactor
**Plan:** resources-module-refactor.md
**Date:** 2026-07-25

### Manual checks

**Admin consolidation (do this first — everything else depends on it):**
- [ ] `grep -c "function buildRow" admin/resources/*.html` returns 0 for all 16 files
- [ ] No `admin/resources/*.html` file contains an inline `<style>` block; all styling comes from `admin-components/resources-list.css`
- [ ] Each of the 15 topic pages loads `admin-resources-pen.js` then `admin-resources-topic.js`
- [ ] Open three different list pages (e.g. OT Verses, Parables, Sources) — each renders its own list, with the header, Switch List dropdown, and Save All bar styled identically to before the change
- [ ] Reorder by drag, edit a title, delete a row, and save — all behave as they did with the inline editor
- [ ] Line count across `admin/resources/` has dropped substantially from the 10,864-line baseline

**Admin — drafts visible and publishable (the finding-1 fix):**
- [ ] Click "+ Add Item", type a title, Save All, then **reload the page** — the new item is still listed (before this plan it vanished)
- [ ] The item shows as Draft; the publish toggle switches it to Published and the state survives a reload
- [ ] The public list page shows the item only once it is Published
- [ ] A save that fails for one row surfaces in the error banner naming that row — not just a count in the status line

**Admin — Move to list:**
- [ ] A row's "Move to list…" dropdown lists all 15 lists plus "Holding pen"
- [ ] Moving an item to another list removes it from the current page and it appears on the target list's page after reload
- [ ] Moving an item to "Holding pen" removes it from the list and it appears as a pen chip
- [ ] The moved item keeps its title, URL, description and publish state

**Admin — holding pen:**
- [ ] The pen panel renders below the list on every resource topic page
- [ ] The pen shows the **same items** on two different list pages (site-wide pool, not per-list)
- [ ] Each chip shows the originating list label
- [ ] "File into this list" appends the item to the currently open list, clears it from the pen, and survives a reload
- [ ] With an empty pen, an explicit empty state is shown — not a blank panel
- [ ] A failed pen fetch shows an error state rather than silently rendering an empty pen

**Admin — subheadings:**
- [ ] "+ Add Subheading" adds a row with a title input only — no URL field, no description field, no ordinal
- [ ] The subheading row is visually distinct from item rows
- [ ] A subheading can be dragged to any position in the list and its position survives Save All + reload
- [ ] A subheading defaults to Published

**Public — chips removed:**
- [ ] No chip row appears on any of the 15 `/resources/<key>.html` pages
- [ ] `document.getElementById('category-nav')` is `null` on a live resource page
- [ ] No console errors and no 404s on page load
- [ ] `/resources/` still shows the full card grid, so every category remains reachable

**Public — subheadings and numbering:**
- [ ] A list containing subheadings renders one `<section>` per heading, each with an `<h3>` and its own `<ol>`
- [ ] Item numbering **restarts at 1** under each subheading
- [ ] Subheadings themselves carry no ordinal
- [ ] Items appearing before the first subheading render in a leading unlabelled list
- [ ] A subheading whose items are all drafts/absent does not render as an orphan heading
- [ ] Scroll past the 30-item pagination boundary — the next batch continues the current section and does not restart the ordinal count
- [ ] Heading hierarchy is intact: page `<h2>` → section `<h3>`, no skipped levels

**Public — OT Verses (the live acceptance check):**
- [ ] `https://thejesuswebsite.org/resources/ot-verses.html` renders **four verses**
- [ ] If fewer appear, check each row's `published_draft` in the admin before treating it as a rendering bug — record which state the rows were in

**API:**
- [ ] `curl https://thejesuswebsite.org/api/resources?list_key=ot-verses` returns only published, non-pen rows
- [ ] `curl` `/api/resources/admin?list_key=ot-verses` without a session returns 401
- [ ] `curl` `/api/resources/admin/holding-pen` without a session returns 401
- [ ] A PUT with an invalid `list_key` returns 400 with the `INVALID_LIST_KEY` code, not a 500
- [ ] A PUT with an invalid `item_type` returns 400 with the `INVALID_RESOURCE_ITEM_TYPE` code
- [ ] No resources route returns a raw `{ error: "..." }` body without an `E-*` code

**Search:**
- [ ] A subheading's text does not appear in site search results under Bible Verses
- [ ] A parked (holding-pen) OT verse does not appear in search results
- [ ] A normal published OT verse still does

**Database:**
- [ ] `PRAGMA table_info(resources)` shows `item_type` (default `'item'`, NOT NULL) and `in_holding_pen` (default `0`, NOT NULL)
- [ ] `idx_resources_holding_pen` exists
- [ ] Existing rows all have `item_type = 'item'` and `in_holding_pen = 0` after the migration
- [ ] `api/tests/helpers/db.js` skips `036_` and the suite runs without a duplicate-column error

### Code-review checks
- [ ] SR-4 — no resources editor logic remains in any `admin/resources/*.html`; every feature exists once in `admin-resources-topic.js`
- [ ] SR-1 — the holding pen lives in its own `admin-resources-pen.js`, not inside the topic editor
- [ ] SQL-3/SQL-4 — `item_type` and `in_holding_pen` go through the `WRITABLE_COLUMNS` whitelist; `list_key` and `item_type` are validated against hardcoded constants in **both** `create()` and `update()`
- [ ] SQL-2 — every new query uses `?`/named placeholders; no interpolated `list_key`
- [ ] JS-2 — admin list, pen fetch, and per-row save failures all surface to the user; no silent empty-list fallback
- [ ] JS-6 — row buttons and the move dropdown are bound by delegation on the list container, not per-row listeners rebuilt on each render
- [ ] CSS-1 — `resources-list.css` styles only the resources editor and stays under 150 lines (split if not)
- [ ] CSS-2 — no hardcoded colours or spacing in the new admin CSS; `--admin-*` / `--space-*` tokens only
- [ ] CSS-5 — no `!important`, no ID selectors in the new rules
- [ ] HTML-1/HTML-3 — public subheadings are real `<h3>` elements inside `<section>`s under the page `<h2>`; each section has its own `<ol>`
- [ ] Every list-membership query also tests `in_holding_pen = 0` (public list, admin list, search `extraWhere`, any count query)
- [ ] The two new `E-*` codes follow the existing `error-codes.js` entry shape (code, category, httpStatus, message, detail, severity)

## Validation: Manuscripts resource page and backend
**Plan:** manuscripts-resource-page.md
**Date:** 2026-12-19

### Manual checks
- [ ] Public list is oldest to newest, undated last, each entry showing three text lines: the common name (or technical alone), then the technical name, date and location on one line, then the description
- [ ] A manuscript mention on an evidence page and on an essay page links same-tab to its entry anchor, and the entry is highlighted on arrival
- [ ] A draft manuscript's mention renders unlinked and the draft is absent from the public list
- [ ] Entry webpage links open externally with their labels; a manuscript with no webpage shows no dead link
- [ ] Admin Manuscripts table is chronological with drafts in place; each filter (Published, Draft, Missing date, Missing location, No webpage, Never mentioned) narrows correctly
- [ ] Editing a common name, date, location and webpage in the backend corrects the public entry and every mention badge without editing any content row
- [ ] BC and range dates sort correctly; year 0 and end-before-start are refused with a toast naming the field
- [ ] Duplicate technical name is refused; Copy `[id:N]` pastes the right token; View entry lands on the right anchor
- [ ] Old admin Manuscripts list editor redirects to the backend; evidence records no longer offer a manuscripts list
- [x] `node api/scripts/check-manuscripts.js --check` passes on a seeded local fixture 20 Dec 2026 (conversion dropped, zero manual rows); server run still to do after deploy and reports missing-field warnings only
- [x] Conversion dry-run report approved before deploy; `--apply` after deploy; backup and restore command recorded **Dropped 20 Dec 2026: preflight found zero manual rows; nothing to convert. Backup still required before deploy (plan §2.12).**
- [ ] Deleting a mentioned manuscript is refused with counts; generic identifiers page cannot edit manuscript fields
- [ ] Admin save is atomic: a failed save leaves the old entry and the editor contents intact
- [ ] Tier 2 seeded check: entry beyond first batch and seeded mention link both land correctly **Scripted seed/API check done 20 Dec 2026; browser check still to do.**

### Code-review checks
- [x] API-5 / TEST-7 — every manuscripts write and admin read is 401 signed out; public list is published-only
- [x] D-130 — publish state changes only through `/publish/identifiers/:id`; save never sends `published_draft`
- [x] MIG-4 — migration 059 and `database/schema.sql` agree; link copy is idempotent
- [x] SQL-10 — chronological query uses the new index (`EXPLAIN QUERY PLAN` noted)
- [x] JS-6 — names, dates, locations, descriptions and link labels are escaped in public and admin rendering
- [x] CSS-2 — no colour or size literal outside the token files in the new styles
- [x] Touch rule + CORE-5 — `database/schema.sql`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/models/identifiers.model.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/models/relations/junctions.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/models/resource.model.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/routes/resources.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/routes/publish.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/server.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/lib/error-codes.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/assets/js/api.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/resources/manuscripts.html`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/resources/index.html`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/assets/js/resources.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/assets/css/pages/resources.css`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/assets/js/utils/content-markers.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/assets/js/evidence-detail.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/resources/manuscripts.html`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/resources/index.html`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/assets/js/admin-layout.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/assets/js/admin-identifiers.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/assets/js/admin-resource-lists-field.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/assets/js/admin-shortcode-help.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/llms.txt`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/.well-known/llms.txt`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/modules.json`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/resource-records.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/about-and-resources-pages.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/api-wiring.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/database.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/public-text-helpers.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/evidence-and-challenge-pages.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/STYLE_GUIDE/content-patterns.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/STYLE_GUIDE/content_shortcodes.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/STYLE_GUIDE/pages-and-admin.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/identifiers.model.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/identifiers-route.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/resource.model.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/resources.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/publish-route.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-resource-records.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-about-and-resources-pages.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-api-wiring.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-database.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-public-text-helpers.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-evidence-and-challenge-pages.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-style-pages-and-admin.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/auth-guard.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/list-route-contracts.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/assets/js/utils/tests/content-markers.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/tests/evidence-detail.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `frontend/tests/resources.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/tests/admin-identifiers.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `admin/tests/admin-resource-lists-field.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/routes/identifiers.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/services/record-saves.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/models/record-save.model.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/record-saves.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/Website_guide.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/public-data-access.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/publishing.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/admin-shell.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/admin-editor-parts.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/server-core.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/mcp-server.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/ARCHITECTURE/save-records.md`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-website-guide.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-public-data-access.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-publishing.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-admin-shell.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-admin-editor-parts.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-server-core.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `api/tests/guide-mcp-server.test.js`: comments give the why and the links, the guide matches the file
- [x] Touch rule + CORE-5 — `setup/CHECKLISTS/resources_tests.md`: comments give the why and the links, the guide matches the file
- [x] TEST-10 — `api/tests/guide-resource-records.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-about-and-resources-pages.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-api-wiring.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-database.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-public-text-helpers.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-evidence-and-challenge-pages.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-style-pages-and-admin.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-website-guide.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-public-data-access.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-publishing.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-admin-shell.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-admin-editor-parts.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-server-core.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-mcp-server.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-style-content-patterns.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-style-content_shortcodes.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [x] TEST-10 — `api/tests/guide-save-records.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Places list with Pleiades numbers, maps and filters
**Plan:** places-list-pleiades.md
**Date:** 2026-12-21

### Manual checks
- [x] Places page shows Popular name, Pleiades number and Map; number and map links open the right pages
- [x] "All" shows every place; "Map" shows only that map's places
- [x] "Pleiades number" finds 678231 (Capernaum); "No Pleiades number" shows only rows with "—"
- [ ] A published Place record with a Pleiades identifier appears once; with another category it does not
- [ ] The page is readable at phone width; other resource lists look unchanged
- [ ] Admin Places list saves a number and maps; a letter in the number shows an error

### Code-review checks
- [ ] MIG-4 / MIG-7 — schema matches the migration; Luke confirmed the data change
- [ ] SQL-9 — derived places use one query
- [ ] JS-6 / CSS-2 — no unescaped database text; no literal values in `places.css`
- [ ] Touch rule + CORE-5 — `database/schema.sql`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/lib/error-codes.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/models/resource.model.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/routes/resources.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/resource.model.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/resources.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/assets/js/admin-resources-topic.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `admin/tests/admin-resources-topic.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `frontend/resources/places.html`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/resource-records.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/about-and-resources-pages.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/maps.md`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/ARCHITECTURE/modules.json`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/guide-resource-records.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `api/tests/guide-about-and-resources-pages.test.js`: comments give the why and the links, the guide matches the file
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md`: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-resource-records.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-about-and-resources-pages.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason

## Validation: Manuscript library IDs
**Plan:** manuscript-library-ids.md
**Date:** 2026-12-26

### Manual checks
- [ ] Admin editor: save `MNTGRCGA01` and `4Q521-1`, open the entry again, and both are there
- [ ] Admin editor: a bad ID is refused and the message names the field
- [ ] Manuscripts page: each ID link opens the correct record
- [ ] Manuscripts page: an entry with typed webpages keeps them, in the decided order
- [ ] A manuscript with only an ID is not in the "No webpage" list

### Code-review checks
- [ ] MIG-4 — migration and `database/schema.sql` hold the same two columns
- [ ] API-4 — the route refuses a wrong shape
- [ ] JS-6 — links come from `registryHref`
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-resource-records.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
