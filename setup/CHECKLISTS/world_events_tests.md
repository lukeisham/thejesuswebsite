## Validation: World Event Records
**Plan:** world-event-records.md
**Date:** 2026-12-24

### Manual checks
- [ ] Admin: create, save, publish, unpublish and delete an event. The code is set once and a deleted code is not used again.
- [ ] The record page shows the code, date, location, picture credit, body, footnotes, sources and related evidence. Empty fields show nothing.
- [ ] `/resources/world-events.html` lists published events oldest first, undated last, each linking to its page.
- [ ] A draft event is absent from the list, the search, collections and the sitemap, and its address returns 404.
- [ ] The evidence editor has no World Events checkbox.

### Code-review checks
- [ ] API-5, TEST-7 — `api/routes/world-events.js` and the new collection routes have both auth tests
- [ ] API-7 — `/admin` is registered before `/:slug` in `api/routes/world-events.js`
- [ ] JS-6 — `world-event-detail.js` and `admin-world-event-form.js` put no record text through unescaped `innerHTML`
- [ ] MIG-4 — `database/schema.sql` matches the migration
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-world-events.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
