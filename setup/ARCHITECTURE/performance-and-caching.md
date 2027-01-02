# Performance and caching

Pages load fast enough that a visitor sees the content without waiting, and a measured gain, not a guess, earns each change that makes loading more complex.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Replies from `https://thejesuswebsite.org` for each path in `PAGES` | `service` | Outside (the live site) |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/scripts/run-lighthouse.js` | `service` | Deploy and server |
| `api/scripts/performance-budget.json` | `snapshot` | Deploy and server |
| `PAGES`, `medianIndex` | `export` | Deploy and server |
| `api/routes/performance.js` | `export` | API wiring |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `https://thejesuswebsite.org` | `service` | Outside (the live site) |
| `getWebVitals`, `windowStart` | `export` | Analytics |
| `web_vitals` | `table` | Analytics |
| `requireAuth`, `ERRORS`, `sendError` | `export` | Server core |
| `Admin`, `AdminLayout`, `AdminAuth` | `global` | Admin shell, Admin API client |
| `lighthouse`, fetched by `npx` at run time | `service` | Outside (the npm registry) |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-performance-and-caching.test.js` covers rows 1 to 3, 5 and 7 to 9. Row 4 is owned by `setup/ARCHITECTURE/deployment.md` and is checked there.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each measured page type keeps LCP at or under 2500 ms, the `lcp` limit in `api/scripts/performance-budget.json`. A loading change counts only when its median LCP is at least 150 ms lower with the change than without it | Deploy and server | A page stays slow, or a change that gains nothing stays and delays the first paint |
| 2 | `MEASURED_RUNS` is 3. One warm-up run is thrown away, three measured runs follow, and the middle run by performance score is kept. A variant is judged on at least three runs, never on one run | Deploy and server | One noisy run decides whether a page passes or a change is kept |
| 3 | Module preload links go only into the detail pages that `PRELOAD_PAGES` names: `collections`, `contextual-essays`, `debate`, `responses`, `historiography`, `popular-challenges`, `academic-challenges`, `news-and-blog`, `blog`, `news`, `evidence`, `sites`, `resources`, `witnesses`, `apologetics`, `world-events` and `timeline-data`, where `evidence` means the site pages under it. No `index` page, search page or arbor page gets them, and neither does the evidence detail page, which carries its text and picture in the HTML (D-224). The rule lives in `setup/ARCHITECTURE/deployment.md` row 23 | Deploy and server | A page that paints without scripts gets its first paint later and gains nothing |
| 4 | The one-year asset cache for `/assets/js/` and `/assets/css/` is owned by `setup/ARCHITECTURE/deployment.md` row 18 | Deploy and server | A browser keeps old code for a year after a deploy |
| 5 | The public news list route and the public blog list route, each with no slug, send the no-cache directive, so a browser and Cloudflare revalidate each time and an unpublished post leaves the list at the next page load. Detail routes keep the 60-second window. A list page reuses its session-storage copy only on Back or Forward | Deploy and server, News and blog pages | A removed post stays in the list for up to a minute at the browser and edge, and for the whole tab session after a Back visit |
| 6 | A second Cache Rule in the Cloudflare dashboard, named API public reads - 60s, makes the public read paths under `/api/` eligible for the edge cache and follows the `Cache-Control` header of the reply. So every private or error reply under those paths sends `no-store`, and a public `GET` never varies by cookie. The HTML rule still excludes the whole API | Server core, Deploy and server | An admin reply is stored at the edge and served to a visitor |
| 7 | The check loads each page over HTTP/2: `CHROME_FLAGS` holds `--disable-quic`. Lighthouse's simulated throttling does not treat HTTP/3 as one shared connection, so over HTTP/3 it overstates LCP | Outside (Lighthouse and Cloudflare) | Pages fail the budget for a delay that the simulation invents, and work goes into the wrong fix |
| 8 | Each run of `.github/workflows/performance-check.yml` saves its Lighthouse reports as a run artifact, also when the budget fails. Why: the score alone does not say what a page waited for, and a local run does not predict GitHub well | `.github/workflows/performance-check.yml` | A failed run leaves nothing to examine |
| 9 | The real-visitor report judges LCP and CLS by `api/scripts/performance-budget.json`, the same limits as the Lighthouse check, and INP by `api/scripts/field-budget.json`. `api/routes/performance.js` writes no limit of its own | Analytics | A lab result and a visitor result disagree about what passes |
