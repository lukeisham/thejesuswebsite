# ESV verses

Pages that cite the Bible show readers the ESV text.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `data-esv-ref` elements with fallback text | `element` | ESV verses and static pages |
| `q` passage reference | `route` | Public data access |
| `passages`, `canonical` | `service` | Outside (ESV API) |
| `ESV_API_KEY` | `global` | Deploy and server (`.env`) |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/esv.js` | `export` | API wiring |
| `GET /esv/passage` | `route` | Public data access |
| `enhanceEsvVerses` | `export` | Evidence and challenge pages |
| `api/lib/passage-reference.js` | `export` | Evidence records |
| `validatePassageFields` | `export` | Evidence records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getEsvPassage` | `export` | Public data access |
| `ERRORS`, `sendError`, `sendValidationError` | `export` | Server core |
| `https://api.esv.org/v3/passage/text/` | `service` | Outside (ESV API) |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-esv-api.test.js` covers these rows, by number, except row 5, which is behaviour. `api/tests/guide-modules.test.js` covers sections 1 to 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The browser reaches the ESV API only through `getEsvPassage()` (JS-5). No browser file names the upstream or holds `ESV_API_KEY` | Public data access | The key is public, and the page still works |
| 2 | Every `data-esv-ref` element holds real fallback text. The verse script replaces only `textContent`, and only after a successful fetch | ESV verses and static pages | An ESV outage leaves a blank gap |
| 3 | A script that inserts `data-esv-ref` markup after page load calls `enhanceEsvVerses()` on the new markup. The first scan runs once | Evidence and challenge pages (`frontend/assets/js/evidence-detail.js`) | The verse stays as fallback text |
| 4 | A citation link has its own address on esv.org. The verse script writes no link address | Static pages (`frontend/about.html`) | The citation is not a link |
| 5 | `data-esv-ref` markup comes only from static HTML or script-built markup, never from body fields. Body text, footnotes and abstracts get plain esv.org links from `verse-links.js`, built on text that is already escaped. The body renderers escape raw HTML | Public text helpers (`frontend/assets/js/utils/verse-links.js`, `frontend/assets/js/utils/markdown.js`, `frontend/assets/js/utils/content-markers.js`) | Authors see the markup as text, and nothing is enhanced |
| 6 | Each page that carries a `data-esv-ref` element loads `frontend/assets/js/esv_verse.js` with its own script tag | ESV verses and static pages | The fallback text stays on the page |
| 7 | `getEsvPassage()` requests `/esv/passage`: the `/esv` mount in `api/server.js`, behind `publicReadLimit`, then the `/passage` route. Each uncached request costs an upstream call | API wiring, Public data access | The fallback text stays, or the upstream calls have no limit |
| 8 | `getEsvPassage()` hands the route body to `frontend/assets/js/esv_verse.js` unchanged as `data`. The verse script reads `data.text` | ESV verses (`frontend/assets/js/esv_verse.js`) | The fallback text stays, with only a console warning |
| 9 | A cited reference passes the length limit and character allowlist of `api/lib/passage-reference.js`. The route and the evidence save both use that file. The guide test checks static pages | Evidence records, Evidence and challenge pages | The route refuses the reference, and the fallback text stays; or the evidence save refuses a verse the page cannot show |
| 10 | A script-built esv.org address comes from `esvPassageUrl` in `frontend/assets/js/utils/verse-links.js`, and no other script holds the `www.esv.org` address. Each body, footnote, abstract, collection, manuscript, evidence and timeline text surface calls `linkVerseReferences` or `esvPassageUrl` | Public text helpers, Essay and response pages, Historiography pages, Collections, About and resources pages, Evidence and challenge pages, Timeline | A typed reference stays plain on one page type, or two address builders drift apart |
