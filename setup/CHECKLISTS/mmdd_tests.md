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
