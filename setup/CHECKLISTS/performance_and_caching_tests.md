## Validation: Real-visitor speed measurements
**Plan:** real-visitor-speed.md
**Date:** 2026-12-28

### Manual checks
- [ ] Live pages hold no `cloudflareinsights` script, and the console shows no policy error
- [ ] Open a public page, then switch tabs: one `POST /api/analytics/web-vitals` answers 204
- [ ] Select Decline, reload, switch tabs: no request
- [ ] `/admin/performance.html` shows LCP, INP, CLS, sample counts and the page table
- [ ] `/admin/performance.html` signed out: no data shows
- [ ] The About page privacy text names the speed measurements

### Code-review checks
- [ ] API-5 — the public write has a permission row and a `PUBLIC_WRITES` entry; `GET /performance` has both auth tests
- [ ] MOD-8 — no layer 1 or 2 file imports a Performance and caching file
- [ ] SR-2 — no new dependency
- [ ] SQL-9 — no query per page in `getWebVitals`
- [ ] JS-6 — `performance.js` writes data with `textContent`
- [ ] Touch rule + CORE-5 — each `modified` file in the plan: comments give the why and the links, the guide matches the file
- [ ] TEST-10 — `api/tests/guide-analytics.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
- [ ] TEST-10 — `api/tests/guide-performance-and-caching.test.js`: fails with the rule, file, line and guide path; exceptions are named with a reason
