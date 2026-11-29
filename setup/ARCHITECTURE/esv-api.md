# ESV verses

Pages that cite the Bible show readers the ESV text without exposing the publisher credential. The server fetches each cited passage, and the browser swaps it in over readable fallback text.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `data-esv-ref` elements with fallback text | `element` | Public page scripts and static pages |
| `q` passage reference | `route` | Public page scripts |
| `passages`, `canonical` | `service` | Outside (ESV API) |
| `ESV_API_KEY` | `global` | Deploy and server (`.env`) |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/esv.js` | `export` | Server core |
| `GET /esv/passage` | `route` | Public page scripts |
| `enhanceEsvVerses` | `export` | Public page scripts |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getEsvPassage` | `export` | Public page scripts |
| `ERRORS`, `sendError`, `sendValidationError` | `export` | Server core |
| `https://api.esv.org/v3/passage/text/` | `service` | Outside (ESV API) |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-esv-api.test.js` covers these rows, by number, except row 5, which is behaviour. `api/tests/guide-modules.test.js` covers sections 1 to 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The browser reaches the ESV API only through `getEsvPassage()` (JS-5). No browser file names the upstream or holds `ESV_API_KEY` | Public page scripts | The key is public, and the page still works |
| 2 | Every `data-esv-ref` element holds real fallback text. The verse script replaces only `textContent`, and only after a successful fetch | Public page scripts and static pages | An ESV outage leaves a blank gap |
| 3 | A script that inserts `data-esv-ref` markup after page load calls `enhanceEsvVerses()` on the new markup. The first scan runs once | Public page scripts (`frontend/assets/js/evidence-detail.js`) | The verse stays as fallback text |
| 4 | A citation link has its own address on esv.org. The verse script writes no link address | Static pages (`frontend/about.html`) | The citation is not a link |
| 5 | ESV citations come from static HTML or script-built markup, not from body fields. The body renderers escape raw HTML | Public page scripts (`frontend/assets/js/utils/markdown.js`, `frontend/assets/js/utils/content-markers.js`) | Authors see the markup as text, and nothing is enhanced |
| 6 | Each page that carries a `data-esv-ref` element loads `frontend/assets/js/esv_verse.js` with its own script tag | Public page scripts and static pages | The fallback text stays on the page |
| 7 | `getEsvPassage()` requests `/esv/passage`: the `/esv` mount in `api/server.js`, behind `publicReadLimit`, then the `/passage` route. Each uncached request costs an upstream call | Server core, Public page scripts | The fallback text stays, or the upstream calls have no limit |
| 8 | `getEsvPassage()` hands the route body to `esv_verse.js` unchanged as `data`. The verse script reads `data.text` | Public page scripts (`frontend/assets/js/api.js`) | The fallback text stays, with only a console warning |
| 9 | A cited reference passes the length limit and character allowlist of the route. This covers static pages and the `primary_verse` and `secondary_verse` of an evidence record. The test checks static pages only | Content records, Public page scripts | The route refuses the reference, and the fallback text stays |
