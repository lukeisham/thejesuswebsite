## Validation: Archaeological site records
**Plan:** archaeological-sites.md
**Date:** 2026-12-23

### Manual checks
- [ ] Admin: create a draft site, save, reload. All fields stay.
- [ ] A draft site is not on `/evidence/sites/` and its address gives the 404 page.
- [ ] Publish: the page appears and is in `sitemap.xml`. Unpublish: the page goes.
- [ ] The list and detail pages read well at phone width.
- [ ] A linked place record opens from the site page.

### Code-review checks
- [ ] API-5, TEST-7 — each guarded route in `api/routes/sites.js` has both auth tests
- [ ] API-7 — `/admin` routes come before `/:slug`
- [ ] JS-6, HTML-6 — site values are escaped in both page scripts and the generated page
- [ ] MIG-3, MIG-4 — migration 085 runs twice; `schema.sql` matches it
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-archaeological-sites.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
