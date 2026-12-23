## Validation: Internal and External Witnesses
**Plan:** witness-records.md
**Date:** 2026-12-24

### Manual checks
- [ ] Admin: a new internal witness gets `IW-001`, a new external one `EW-001`; the type cannot change after the first save
- [ ] Admin: a save with no title is refused and names the field
- [ ] List pages: published records only, oldest first, each with code, title, thumbnail, author and date
- [ ] Witness page: picture with alt text and credit, description, facts with a value only; a draft slug shows "not found"
- [ ] Evidence editor: no Internal or External Witnesses checkbox
- [ ] Site pages still show their photo credit
- [ ] Narrow screen: list row and witness page do not overflow
- [ ] Editor: a footnote, a citation and a figure save and show on the witness page, with notes and bibliography lists
- [ ] Manuscript link: the witness page opens the manuscript entry, and its cited count rises by one
- [ ] Search: a published witness is found under Witnesses; a draft is not
- [ ] Collections: witnesses can be added, reordered and removed; drafts do not show publicly
- [ ] MCP: `getWitnessBySlug` returns a published witness and "not found" for a draft
- [ ] Sources: a source cited by a witness cannot be deleted

### Code-review checks
- [ ] API-5, TEST-7 — `api/routes/witnesses.js`: 401 and pass tests for every signed-in route
- [ ] API-7 — `api/routes/witnesses.js`: `/admin` paths come before `/:slug`
- [ ] MIG-3, MIG-4 — migration 102 runs twice and matches `database/schema.sql`
- [ ] JS-6 — `witness-detail.js`, `resources.js`, `admin-witness-form.js`: no unescaped data
- [ ] CSS-2 — `pages/witnesses.css`, `pages/resources.css`: tokens only
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-witnesses.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-resource-records.test.js`: same
- [ ] TEST-10 — `api/tests/guide-server-core.test.js`: same
- [ ] API-5, TEST-7 — `api/routes/collections.js`: auth tests for each witness route
- [ ] SQL-6, SQL-7 — witness triggers have `WHEN` guards and keep the index in step
- [ ] TEST-10 — `api/tests/guide-search.test.js`: same
- [ ] TEST-10 — `api/tests/guide-collections.test.js`: same
