# Performance and caching

Pages load fast and stay fresh. Visitors get cached copies that live data confirms, and new code or data reaches them within a minute. Without such a change, cached copies last a long time.

**Source of truth:** `deploy/nginx.conf`, `api/middleware/security-headers.js` and `api/middleware/auth.js` — win any disagreement with this doc.
**Spans:** `deploy/nginx.conf`, `api/services/page-generator.js`, `.github/workflows/deploy.yml`, `api/scripts/preload-modules.js`, `api/middleware/security-headers.js`, `api/middleware/auth.js`, `api/scripts/version-assets.js`, `api/scripts/generate-maps/index.js`, `api/scripts/check-live-headers.js`, `api/scripts/embed-initial-data.js`, `frontend/assets/js/utils/lazy-load.js`, `frontend/assets/js/utils/data-revalidation.js`, `api/scripts/run-lighthouse.js`, `.github/workflows/performance-check.yml`.

## 1. Invariants

| Must hold | Why | Breaks silently if violated |
|---|---|---|
| Versioned JS and CSS (`/assets/js/`, `/assets/css/`) are cached immutable for a year, and their URLs change at every deploy | `api/scripts/version-assets.js` stamps the URLs (`deployment.md`) | A deploy that skips the stamp serves old code from the browser cache for a year |
| Other `/assets/` files, such as images, are cached immutable for a year at stable URLs. A replaced image gets a new filename | The URL is the cache key | The old image stays in browsers and at the edge |
| `/assets/images/maps/` is the exception: it revalidates and uses `?v=`. After `api/scripts/generate-maps/` rewrites an SVG, a new migration bumps `?v=` on `maps.image_path` | The map files keep their filenames | Returning browsers keep the old map artwork |
| HTML is `max-age=60` for browsers (D-013). A Cloudflare Cache Rule keeps a 200 page at the edge for one day and leaves the browser time to the origin header (D-070), for every path outside `/api/`, `/admin/`, `/assets/`, `/uploads/` and `/mcp`. A status of 400 or more is not stored. A second rule makes `/assets/` eligible for cache by the origin header, except `/assets/data/`, which a deploy rewrites at the same URL and row 11 covers. Each deploy purges the HTML at the edge and never `/assets/` (`deployment.md`). Smart Tiered Cache is on (D-071) | A browser copy cannot be purged, so the browser time stays short. The deploy purges the edge copy. An edit shows through the public API within 60 seconds, because the HTML holds only the page head and the snapshot from the last deploy, so a long edge time hides no content | A longer origin `max-age` keeps old HTML in browsers after a deploy, and old markup runs against new scripts. The guide test `api/tests/guide-performance-and-caching.test.js` pins the header. The Cache Rule and Tiered Cache are in the Cloudflare dashboard, so no repo test sees them. After each deploy, `api/scripts/check-live-headers.js` fails the job if a repeat request for a page is not an edge HIT, which shows that the Cache Rule is off. Tiered Cache leaves no header, so nothing sees it |
| `/admin/` always revalidates, and authenticated API responses are `no-store` | Admin pages and private data must never come from a cache | An editor sees an old admin page, or a shared cache holds private data |
| Every `Cache-Control` value is read where it is set: `deploy/nginx.conf` for static files and HTML, `api/middleware/security-headers.js` for public `/api/` reads, `api/middleware/auth.js` for authenticated responses | This doc states the shape of the policy, not the values | A value copied into a doc or a second file drifts |
| List and visual pages carry an embedded snapshot, and `utils/data-revalidation.js` re-renders only if the live data differs | The first paint needs no fetch | A change to the renderer that skips the snapshot makes the page flash or jump (`publishing.md`) |
| ES modules stay `defer`red at the bottom of `<body>` (HTML-4). Images use native `loading="lazy"` or `data-src`, which `utils/lazy-load.js` swaps in. The eager exceptions are named in `image-display.md` row 2 | A blocking script or an eager image delays the first paint | The page loads slower and no test fails |
| Module preload links (`<link rel="modulepreload">`, one per file of the static import chain of the page's scripts) are written at deploy by `api/scripts/preload-modules.js`, after the page generation and before the asset stamp, and only into the pages that `PRELOAD_PAGES` names: the detail pages whose text comes from an API read. Other pages get none. No committed file holds a block (D-073, D-074) | The stamp must see the links, so that each link names the versioned file that the page imports. The links share the network with the render-blocking stylesheets, so on a page that paints without waiting for scripts they delay the first paint and gain nothing | A link with no version, or a committed block with an old one, names a file that the page does not import, and the browser fetches every module twice. A page with static first content becomes slower, and no other test fails. Guide tests: `api/tests/guide-performance-and-caching.test.js` (no committed block, and the list against the real pages) and `api/tests/guide-deployment.test.js` (order) |
| A generated evidence page preloads its primary picture with the same `srcset` and `sizes` as the `<img>` that its script draws (`image-display.md` row 10) | The picture is the Largest Contentful Paint element, and without the preload the browser asks for it only after the API read | A preload that differs from the tag downloads the picture twice, and one that is missing paints it later. No page breaks |
| `/assets/data/` is `no-cache`, so each use revalidates. nginx's ETag makes a repeat a cheap 304. A deploy rewrites its files at the same URL | That URL never changes, so the year-long rule of rows 1 and 2 would keep old data in browsers | Browsers keep old data for a year, such as the About page's Created and Edited line. The guide test `api/tests/guide-performance-and-caching.test.js` pins the header |

The guide test `api/tests/guide-performance-and-caching.test.js` (TEST-10) also pins rows 1 to 5 and row 11: each nginx location keeps its `Cache-Control`, and `/assets/` has no `^~` modifier. For row 3 it holds a hash and a `?v=` for each map SVG (`MAP_STAMPS`). A changed SVG fails the test until a migration bumps `?v=` and the table is updated.

Rows 1 to 5, and the `?v=` stamp, are also read from the live public site after each deploy by `api/scripts/check-live-headers.js`. It takes the expected values from `deploy/nginx.conf`, so nothing is copied. It never reads `/admin/`, which sits behind a login, so row 5 is checked as text only.

## 2. Performance budget

Every page type must load inside these limits on a mobile connection. They are Google's "good" marks. Measure the deployed site with Lighthouse (mobile preset) or WebPageTest, never a local copy. The check reads this table, so the numbers live here and nowhere else.

| Key | Metric | Limit |
| :-- | :--- | :--- |
| `score` | Lighthouse performance score (0 to 100) | at least 90 |
| `lcp` | Largest Contentful Paint, in milliseconds | at most 2500 |
| `cls` | Cumulative Layout Shift | at most 0.1 |
| `tbt` | Total Blocking Time, in milliseconds | at most 200 |

WebPageTest gives no performance score, so a WebPageTest result is checked against `lcp`, `cls` and `tbt` only.

### 2.1 Pages covered

One representative page stands for each page type, and each page is checked against the whole table above. The list of addresses is `PAGES` in `api/scripts/run-lighthouse.js`. This table must match it. Admin pages are not covered.

| Name | Address | Page type |
| :-- | :--- | :--- |
| `home` | `/` | Home page |
| `list` | `/news-and-blog/news/` | List page |
| `detail` | `/contextual-essays/census-of-quirinius` | Detail page |
| `evidence` | `/evidence/the-logos` | Evidence page |
| `timeline` | `/evidence/timeline/` | Timeline |
| `arbor` | `/evidence/arbor.html` | Arbor diagram |
| `maps` | `/evidence/maps/galilee.html` | Maps |
| `debate` | `/debate/` | Debate |
| `resources` | `/resources/` | Resources |

A page that returns an error status fails the check, so a removed page cannot pass quietly. Each deploy purges the HTML at the edge and then warms it, but a page that Cloudflare dropped still loads cold from the VPS. The warm-up run fills the cache first, so the result shows the page as a returning visitor sees it. Pick a new representative page and update both lists when a page is removed.

### 2.2 Running the check

The check is opt-in. `npm test` never runs it, and no deploy step calls it. The guide test is `api/tests/perf/guide-performance-and-caching.test.js` (TEST-10). It fails and names the metric, the value and the limit when a saved result breaks the table. The helper that reads this table is covered by `api/tests/performance-budget.test.js`, which does run in `npm test`.

| Step | Command or action |
| :-- | :--- |
| Measure with Lighthouse | `cd api && npm run perf:lighthouse` warms each page with one discarded run, measures it three times, and saves the middle run by score as one report per page in `api/perf-results/` |
| Measure with WebPageTest | Save its JSON result as `api/perf-results/webpagetest-<name>-<date>.json`, with the page name from section 2.1 |
| Check the newest result for each page and tool | `cd api && npm run test:perf` |
| Run both on GitHub | Actions tab, "Performance check", Run workflow. GitHub emails a failed run |
| Ask in chat | When Luke asks for a performance test, the agent runs `gh workflow run performance-check.yml`, watches the run with `gh run watch`, and reports the result in chat. The workflow runs on GitHub, so its file must be on `main` first. Luke also gets the GitHub email if the run fails |

## 3. Shape

- **Static files and HTML:** `deploy/nginx.conf`.
- **Public API reads:** `api/middleware/security-headers.js`.
- **Authenticated responses:** `api/middleware/auth.js`.
- **Page load:** `api/scripts/preload-modules.js` writes the module preloads at deploy (row 9). The page generator writes the preload of the page data (`publishing.md`) and of the evidence picture (row 10).
- **Edge:** a Cloudflare Cache Rule (one day for a 200 page) and Smart Tiered Cache, purged by the deploy workflow (`deployment.md`).
- **Live headers:** `api/scripts/check-live-headers.js`, run by the `Check live cache headers` step of `deploy.yml` after the purge (`deployment.md`).
- **Measurement:**

```
run-lighthouse.js (PAGES) ─> perf-results/lighthouse-<name>-*.json ─┐
WebPageTest JSON ──────────> perf-results/webpagetest-<name>-*.json ┼─> test:perf ─> pass, or fail naming page and metric
Budget table in this guide ─────────────────────────────────────────┘
```

  `performance-check.yml` runs the Lighthouse script and then `test:perf` on GitHub. It starts only by hand.

## 4. Extending it

- **A new page or component:** reuse the shared CSS and JS. Do not add per-page files that repeat a shared component (SR-3).
- **A new cache rule:** change `deploy/nginx.conf` or the middleware, then check the deployed response headers on the VPS. A change in `deploy/nginx.conf` also needs the symlink in `deployment.md`, and an update of `LOCATION_RULES` in the guide test. A new cache class also needs a check in `api/scripts/check-live-headers.js`.
- **A new page type with a module preload:** build a caching proxy that serves the live page from memory, with and without the `<!-- modulepreload -->` block, and run Lighthouse with one warm-up and three runs per variant. Add a `PRELOAD_PAGES` entry in `api/scripts/preload-modules.js` only if the median LCP is at least 150 ms lower with the block, and the gain shows again in at least three runs of the `Performance check` workflow for each variant, because one run varies by about 200 ms. Otherwise name the page in `NOT_PRELOADED` in the guide test, with the numbers.
- **A performance change:** measure the deployed VPS, not local, with Lighthouse or WebPageTest (section 2). A change that does not move a measured number is not done.
- **A new limit or a new metric:** edit the table in section 2, and add the reader for the metric in `api/tests/helpers/performance-budget.js`.

## 5. Not documented here

The exact `Cache-Control` values and the Cloudflare rule text. Read them in the files named above and in the Cloudflare dashboard.
