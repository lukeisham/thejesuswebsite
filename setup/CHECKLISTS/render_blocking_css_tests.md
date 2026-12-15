## Validation: Render-blocking CSS and the LCP budget
**Plan:** render-blocking-css-lcp.md
**Date:** 2026-12-15

### Manual checks
- [ ] Baseline table: stylesheet count and bytes for the evidence detail page, the essay page, the home page and the news list, from the live site and the local dev server.
- [ ] Throttling mode: `api/scripts/run-lighthouse.js` names the throttling mode used for the LCP score. Recorded in the results section below.
- [ ] Unused CSS: share of each stylesheet that each page type does not use, from the browser coverage tool.
- [ ] Baseline LCP: three runs each with applied throttling and simulated throttling, all runs listed, median shown.
- [ ] Each prototype (G, F, B, C, E, D): the same three-run table as the baseline, with the change from the baseline in milliseconds.
- [ ] Early Hints (G): the browser starts the stylesheet requests before the HTML response ends.
- [ ] Non-blocking load (E): first paint, layout shift and any flash of unstyled text, recorded for each page.
- [ ] Live runs: three runs of `performance-check.yml` for each variant Luke approves, scores listed.
- [ ] Tier 2 (local): `document.querySelectorAll('link[rel="stylesheet"]').length` on `/evidence/the-logos` and `/contextual-essays/census-of-quirinius`, and the visible headings and picture render.
- [ ] Tier 3 (live, public pages, no sign-in): `https://thejesuswebsite.org/evidence/the-logos` and `https://thejesuswebsite.org/contextual-essays/census-of-quirinius` render with their real content, and the console shows no error.

### Code-review checks
- [ ] CSS-1 — a deploy-time join (options B, C) leaves each source file as one file per component.
- [ ] JS-8 — no bundler, transpiler or framework is added to `frontend/`.
- [ ] SR-2 — no new package is added to `api/package.json` or the repo.
- [ ] HTML-4 — critical CSS (option D) and non-blocking load (option E) meet the rule and style guide §11.2, or Luke grants an exception.
- [ ] D-066 — no inline `onload` handler or new inline script is added to a page without Luke's grant.
- [ ] D-004 and D-005 — `variables.css` stays one file, and breakpoints stay literal.
- [ ] TEST-10 — not applicable, no guide row is changed in this plan.
- [ ] Touch rule + CORE-5 — `setup/ISSUES/issues.md`: the appended row follows the header format, and the number is one past the highest.
- [ ] Touch rule + CORE-5 — `setup/Decisions_log.md` (only if the decision is logged): one `Decision` row, ID D-125 or the next free ID.

### Results

| Date | Item | Result |
| :-- | :-- | :-- |
| 2026-12-15 | Plan written | Not yet measured |
