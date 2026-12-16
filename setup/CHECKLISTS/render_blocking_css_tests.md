## Validation: Render-blocking CSS and the LCP budget
**Plan:** render-blocking-css-lcp.md
**Date:** 2026-12-16

Results to the 2.5 decision gate, then the ship round. Luke chose option 1, Option A with F as housekeeping, on 2026-12-16.

### 1. Throttling mode and score source

- `api/scripts/run-lighthouse.js` measures 9 live page types at `https://thejesuswebsite.org`: home, news list, essay detail, evidence detail, timeline, arbor, maps, debate, resources.
- One warm-up run per page is thrown away. `MEASURED_RUNS` is 3. The saved report is the middle run by performance score, not by LCP.
- Lighthouse 13.5.0 is fetched by `npx` at run time. It is not a repo dependency (SR-2).
- No throttling flag is passed. In Lighthouse 13.5.0 the defaults are mobile form factor, `mobileSlow4G`, and `throttlingMethod: 'simulate'`. The score is simulated throttling: the page loads unthrottled, then Slow 4G and a 4x CPU slowdown are modelled.
- Applied throttling is `--throttling-method=devtools`. The script and `.github/workflows/performance-check.yml` never pass it. The performance check judges simulated throttling only.
- The workflow is manual only (`workflow_dispatch`). It runs `npm run perf:lighthouse`, then `npm run test:perf`, against the budget in `api/scripts/performance-budget.json`: score at least 90, LCP at most 2500 ms, CLS at most 0.1, TBT at most 200 ms.

### 2. Baseline stylesheet count and bytes

Template count and live count agree on all four pages (curl of the live pages, 2026-12-16, all HTTP 200, Cloudflare HIT). Live pages add only the deploy stamp, module preload links on evidence and essay, and an API preload. No stylesheet preload, no `media="print"` swap, no inline style.

| Page | Template | Sheets | CSS bytes, raw | CSS bytes, gzip summed per file | Live sheets |
| :-- | :-- | --: | --: | --: | --: |
| Evidence detail | `frontend/evidence/[slug].html` | 23 | 66,712 | 19,344 | 23 |
| Essay | `frontend/contextual-essays/[slug].html` | 24 | 67,277 | 19,323 | 24 |
| Home | `frontend/index.html` | 14 | 45,096 | 12,879 | 14 |
| News list | `frontend/news-and-blog/news/index.html` | 20 | 57,179 | 15,904 | 20 |

`variables.css` is 10,784 bytes raw, the largest sheet on every page. D-004 keeps it one file.

### 3. Unused CSS: static analysis, not coverage

Browser coverage could not run: this machine has no Chrome (section 5). Static selector matching was done instead: each sheet's class and id selectors against the template plus the full JS import chain. It is not coverage. It cannot see API content HTML, dynamic class names, or interaction states.

- Evidence detail: 98 of 306 selectors have no static match. Essay: 77 of 312. Most are shared utility variants, for example grid column classes and icon sizes. Those sheets still have matched selectors. They are not drop candidates.
- One zero-match sheet: `evidence-list.css` on the evidence detail page, 17 of 17 selectors unmatched, 2,647 bytes raw. Its classes are made only by `evidence-list.js`, which that page does not load. Low risk, but a browser render check must still pass before the link is removed.
- Essay: no zero-match sheet.

### 4. Prototypes, scratch only, nothing committed

| Option | Evidence requests | Essay requests | Bytes | Note |
| :-- | --: | --: | :-- | :-- |
| Baseline | 23 | 24 | 66,712 / 67,277 raw | |
| B, shared base bundle, 12 common sheets joined | 12 | 13 | Bundle 36,534 raw, 8,066 gzip joined against 10,405 summed | Common-sheet order differs on the essay page, and `footer.css` sits between layout and component sheets, so cascade order needs a check |
| C, per-page bundle | 1 | 1 | 13,453 / 13,504 gzip joined against 19,344 / 19,323 summed | Loses cross-page-type cache reuse. The 2026-12-15 essay trial of this shape gained 101 ms applied and 0 simulated, under the 150 ms mark |
| F, drop zero-match sheets | 22 | 24 | Saves 2,647 raw on evidence, 0 on essay | Housekeeping, not a 150 ms claim |
| D, inline critical CSS | 14 left if base and layout inline | 15 left | Adds 31,562 bytes to every HTML page | HTML is re-sent each view. The sheets are cached for a year. A true above-the-fold subset needs a browser |
| E, non-blocking load | 23, non-blocking | 24, non-blocking | Unchanged | The sheets carry the layout and every token. First paint would be unstyled, then a full re-layout. The standard swap needs an inline `onload` handler on each link, which D-066 blocks without Luke's grant |
| G, Early Hints | 23, started earlier | 24, started earlier | Unchanged | `deploy/nginx.conf` has no 103 response and no preload `Link` headers. Cloudflare Early Hints needs stamped preload headers from the origin and Luke's dashboard toggle. The pages are edge-cached static HTML, so the gain ceiling is low |

### 5. Measurement that could not run

No LCP, FCP, CLS or Lighthouse score was measured in this run.

- `which google-chrome chromium chromium-browser` found nothing, exit 1. No Chrome in `/usr/bin`.
- `npx --yes lighthouse@13.5.0 --version` prints 13.5.0. Running it fails at once, exit 1: `The CHROME_PATH environment variable must be set to a Chrome/Chromium executable`. No report was made. Nothing was installed.
- So there are no caching-proxy runs, no applied against simulated comparison, no warm-cache timing, and no flash or layout-shift observation. The deciding runs, at least three per variant under both throttling modes, need a machine with Chrome: Luke's Mac, or GitHub Actions for the live simulated numbers.
- The only LCP evidence is the issue 583 record. Essay merge trial 2026-12-15: applied 1678 against 1779 ms, a 101 ms gain, simulated no change. Evidence preload D-122 and D-123: live applied medians 2328 and 2282 ms after, simulated 3356 and 3528 ms.

### 6. Rule check for each option

| Option | Rule cost |
| :-- | :-- |
| A, do nothing | No rule cost. The essay simulated LCP stays open in issue 583 |
| B, shared base bundle | CSS-1 and JS-8 hold if the join is a deploy script and the sources stay separate. No new dependency with a standard-library script. Cascade order must be checked. The 150 ms gain is not shown |
| C, per-page bundle | As B, plus page-generator work. Already trialled under the 150 ms mark. Fresh three-run evidence in both modes would be needed to revive it |
| F, drop `evidence-list.css` from evidence detail | No rule cost. One link removed. Needs a render check. It cannot reach 150 ms alone |
| D, inline critical CSS | Needs Luke's grant and a Permission row. Whole-sheet inline sizes argue against it. A true subset is unmeasured |
| E, non-blocking load | Needs Luke's grant. The inline handler breaches D-066. Flash and layout-shift risk is unmeasured, and the CLS budget is 0.1 |
| G, Early Hints | No code rule cost. Needs stamped preload headers and Luke's Cloudflare toggle before any measurement |

### 7. Recommendation for Luke's choice (plan 2.5)

No option has earned the 150 ms claim of D-074 and D-075. The one option with trial data, C, came in under the mark applied and flat simulated.

1. **Option A, with F as housekeeping. Recommended.** Ship no CSS method. Remove the `evidence-list.css` link from the evidence detail template after a render check, log the decision, and close issue 583 only if Luke accepts A in writing. Consequence: the essay simulated LCP stays as it is, and no deploy script or grant is added.
2. **Trial B first, ship only if it earns 150 ms.** Measure the shared base bundle against the baseline on a Chrome machine, at least three runs per variant under applied and simulated throttling, evidence and essay. Consequence: a measurement round before any ship round, and a cascade-order check. If it fails the mark, the answer is A.
3. **Option C, per-page bundle.** Consequence: it revives a shape that already failed the mark once, and it loses cross-page cache reuse. It needs fresh evidence first.
4. **Option G, Early Hints.** Consequence: Luke sets the Cloudflare toggle, stamped preload headers are added, then it is measured. The ceiling on edge-cached pages is low.
5. **Option D or E.** Consequence: each needs Luke's grant first, D a Permission row as well, and both carry size or layout-shift risk that is unmeasured.

### 8. Performance guide (issue 663)

- New module `Performance and caching`, layer 4, in `setup/ARCHITECTURE/modules.json`. Its files are `api/scripts/run-lighthouse.js` and `api/scripts/performance-budget.json`. `run-lighthouse.js` was removed from `Deploy and server`. The budget file was in no module, so it moved from nowhere; the plan said both files were in `Deploy and server`, and that was half stale.
- New guide `setup/ARCHITECTURE/performance-and-caching.md`, intent 27 words, four CORE-3 parts, rows 1 to 4. Rows 3 and 4 name `deployment.md` rows 23 and 18 as owner.
- `setup/ARCHITECTURE/Website_guide.md` Layers row 4 now names the new module. The plan did not name that file. A guide test requires it.
- New test `api/tests/guide-performance-and-caching.test.js`, 4 tests, all pass. Each check was proved able to fail, then restored: budget 2500 to 2400 failed row 1, `MEASURED_RUNS` 3 to 1 failed row 2, dropping `arbor` from guide row 3 failed row 3. After restore, 4 pass, 0 fail.
- One row added to `setup/ARCHITECTURE/INDEX.md`.
- `node setup/scripts/guide-drift.js`: 51 module guides, 51 CHANGED, 0 FAIL. The new guide is CHANGED, and so is every other guide in this copy. `--accept` was not run. It is Luke's.
- `node setup/scripts/check-architecture-docs.js`: 540 path references checked, all resolve.
- Issue 663 Status is `resolved`, changed by script, that cell only. Issue 583 stays `open`.

### 9. Tier 1 smoke test

`cd api && npm test`: 4699 tests, 678 suites, 4699 pass, 0 fail. `guide-modules.test.js` alone: 496 pass, 0 fail. `guide-website-guide.test.js`: 293 pass, 0 fail.

Tier 2 was not run: no page template changed in this round. Tier 3 waits for Luke's choice, the ship round, and the deploy.

### 10. Ship round: Option A with F housekeeping (2026-12-16)

Luke chose option 1 in section 7 on 2026-12-16. That is his written acceptance of Option A, so issue 583 is resolved and the choice is logged as D-129. No CSS method was shipped.

Render check before removal, all in the working copy:

- `evidence-list.css` has 17 selectors over 10 classes. None of the 10 class names appears in `frontend/evidence/[slug].html` (the only match for `evidence-list` was the stylesheet filename itself) or in any of the 25 files in the import chain of the three scripts the template loads (`evidence-detail.js`, `esv_verse.js`, `main.js`).
- Repo-wide, the `evidence-row*` classes are made only by `frontend/assets/js/evidence-list.js`, which evidence detail does not load. `evidence-list-header` appears only on the blog and news list pages.
- `api/config/content-pages.js` names `frontend/evidence/[slug].html` as the evidence template and `frontend/evidence/` as the output directory, so generated evidence pages inherit the change at the next page generation.
- The sheet itself stays: `frontend/evidence/index.html` and `frontend/evidence/search.html` still link it, and it still serves HTTP 200 locally.
- Served locally and fetched with curl after removal: template HTTP 200, 22 `rel="stylesheet"` links (was 23), no `evidence-list.css` reference, `<h1 id="page-h1">` and figure markup present. No browser check ran: this machine has no Chrome, and the cloud browser cannot reach a local dev origin. The browser render check is part of Luke's Tier 3 live check after deploy.

Change made: the one `evidence-list.css` link line removed from `frontend/evidence/[slug].html` by script, plus two comments that only restated the markup (AG-6 rung 1; the `<!-- SEO -->` marker stays, a guide test reads it). Evidence detail CSS falls by 2,647 raw bytes, one request fewer. No other template changed; the essay page had no zero-match sheet.

- Decision D-129 appended to `setup/Decisions_log.md` by script. Issue 583 Status is `resolved`, changed by script, that cell only. Issue 663 was already resolved and was not touched.
- Tier 1 after the ship round: `cd api && npm test`, 4699 tests, 678 suites, 4699 pass, 0 fail.
- `node setup/scripts/guide-drift.js` again: 51 module guides, 51 CHANGED, 0 FAIL. `--accept` not run. It is Luke's.
- Live variant runs of `performance-check.yml` were not run: no variant was shortlisted and Option A ships no variant to measure. The performance check's three runs belong to Luke's Tier 3 check after deploy.

### 11. Performance check after deploy (2026-12-16)

Three manual runs of `performance-check.yml` on `main`, simulated throttling. All three runs failed the budget. LCP in ms of the middle run by score.

| Page | Run 49687841658 | Run 49689210409 | Run 49690394693 |
| :-- | :-- | :-- | :-- |
| Evidence detail | 3518, score 87, fail | 3246, score 89, fail | 3387, score 88, fail |
| Essay | 3040, fail | 2652, fail | 2910, fail |
| News list | 2641, fail | 2629, fail | 2680, fail |
| Galilee map | 2974, fail | 2960, fail | 2891, fail |
| Timeline | 2617, fail | 2623, fail | pass |
| Home | 2509, fail | pass | pass |
| Arbor, debate, resources | pass | pass | pass |

Evidence and essay are the accepted outcome of Option A (D-129). News list, maps and timeline are logged as issue 672.

### Manual checks left

- [x] Luke chose option 1, Option A with F housekeeping, on 2026-12-16. That accepts A in writing, so issue 583 is resolved and D-129 is logged.
- [ ] If B or C is trialled: at least three runs per variant under applied and simulated throttling, on a Chrome machine, every run recorded here.
- [x] F shipped 2026-12-16. Evidence detail renders in real Chrome after deploy: 22 sheets, heading and picture shown, no console errors seen.
- [ ] Live variant runs of `performance-check.yml`: not run, superseded by the Option A choice. No variant exists to measure. Three runs after deploy are part of Tier 3.
- [x] Tier 3 live check after deploy, commit 92d3348: evidence and essay pages render in real Chrome, no console errors seen. The three performance-check runs are in section 11 and all failed the budget.

### Code-review checks

- [x] CSS-1, JS-8, SR-2, HTML-4, D-066, D-004 and D-005: the ship round removed one stylesheet link and added nothing, so none is breached. Rule cost per option is in section 6.
- [x] TEST-10: the new guide rows that a text search can check have a guide test, proved able to fail.
- [x] Touch rule and CORE-5: `modules.json`, `INDEX.md`, `Website_guide.md` and `issues.md` were checked as whole files. Only the named rows and cells changed.
- [x] Decisions log row D-129 appended by script on 2026-12-16, following the log's format. The plan said D-125; the log already ran to D-128.

### Results

| Date | Item | Result |
| :-- | :-- | :-- |
| 2026-12-15 | Plan written | Not yet measured |
| 2026-12-16 | Baseline, static analysis, prototypes, guide | No option earned 150 ms. Guide shipped in the working copy, issue 663 resolved there. Stopped at the 2.5 gate for Luke's choice |
| 2026-12-16 | Ship round: Option A with F | Luke chose option 1. `evidence-list.css` link removed from evidence detail after the section 10 checks, D-129 logged, issue 583 resolved, 4699 tests pass. Push and Tier 3 are Luke's |
