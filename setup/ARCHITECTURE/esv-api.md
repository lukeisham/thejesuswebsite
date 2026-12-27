# ESV verses

Every Bible reference shows once, as a link to esv.org, and its text appears on hover or focus. A reader learns when esv.org cannot be reached.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `click`, `pointerover`, `focusin`, `focusout` and `keydown` on an ESV link | `user action` | Visitors |
| The ESV link address on the page | `element` | Public text helpers, Evidence and challenge pages, About and resources pages |
| `navigator.onLine` | `snapshot` | Browser |
| `q` passage reference | `route` | Public data access |
| `passages`, `canonical` | `service` | Outside (ESV API) |
| `ESV_API_KEY` | `global` | Deploy and server (`.env`) |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `initEsvLinkGuard`, `initEsvVerseTooltip` | `export` | Site chrome scripts |
| `api/routes/esv.js` | `export` | API wiring |
| `GET /esv/passage` | `route` | Public data access |
| `api/lib/passage-reference.js` | `export` | Evidence records |
| `validatePassageFields`, `findBadPassageField` | `export` | Evidence records |
| `normalizePassageReference` | `export` | Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `ESV_ORIGIN` | `export` | Public text helpers |
| `getEsvPassage`, `probeEsvOrigin` | `export` | Public data access |
| `showToast` | `export` | Public DOM helpers |
| `ERRORS`, `sendError`, `sendValidationError` | `export` | Server core |
| `https://api.esv.org/v3/passage/text/` | `service` | Outside (ESV API) |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-esv-api.test.js` covers rows 1, 2, 3, 6, 7, 8, 9 and 10 and the page-stylesheet row of `setup/ARCHITECTURE/public-components.md` by text scan. `api/tests/guide-modules.test.js` covers sections 1 to 3. `frontend/tests/esv-link-guard.test.js` and `frontend/tests/esv-verse-tooltip.test.js` cover rows 4 and 5 as behaviour.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The browser reaches the ESV API only through `getEsvPassage()` (JS-5). No browser file names the upstream or holds `ESV_API_KEY` | Public data access | The key is public, and the page still works |
| 2 | Each Bible reference appears once, as a link to esv.org. No shipped file carries a data-esv-ref element or loads esv_verse.js | Evidence and challenge pages, About and resources pages, Public text helpers | A page prints the reference twice, or the reader has no link to esv.org |
| 3 | `frontend/assets/js/main.js` imports and calls `initEsvLinkGuard()` and `initEsvVerseTooltip()`, so each page that loads it has both. No page script wires an ESV link itself | Site chrome scripts | A page loses the tooltip or the unreachable notice |
| 4 | The tooltip fetches a passage with `getEsvPassage()` only on hover or keyboard focus of an ESV link, once for each reference for the page's life. While loading, and after a failure or offline, it shows no tooltip | Public data access | A page load spends ESV API calls, or a failed hover shows an empty box |
| 5 | The link guard never delays or cancels a click while the browser is online; it probes esv.org beside the click. Offline it cancels the click. A failed probe shows the unreachable toast, one at a time | Deploy and server, Public DOM helpers | The browser blocks a late new tab, or a failed click is silent |
| 6 | Both page policy strings allow the browser to probe `https://www.esv.org` through `connect-src 'self' https://www.esv.org` in `deploy/nginx-http.conf` and `api/middleware/security-headers.js` | Deploy and server | The browser blocks the probe in production, and no toast appears |
| 7 | `getEsvPassage()` requests `/esv/passage`: the `/esv` mount in `api/server.js`, behind `publicReadLimit`, then the `/passage` route. Each uncached request costs an upstream call | API wiring, Public data access | The passage fetch misses the route, or the upstream calls have no limit |
| 8 | `getEsvPassage()` hands the route body to the tooltip unchanged as `data`. The tooltip reads `data.text` | Public data access, ESV verses | The tooltip shows no text, with only a console warning |
| 9 | A cited reference passes the length limit and character allowlist of `api/lib/passage-reference.js`. The route and the evidence save both use that file. The guide test checks static pages | Evidence records, Evidence and challenge pages | The route refuses the reference, or the evidence save refuses a verse the page cannot show |
| 10 | A script holds the esv.org host only through `ESV_ORIGIN` in `frontend/assets/js/utils/verse-links.js`; no other script holds the address. Each body, footnote, abstract, collection, manuscript, evidence and timeline text surface calls `linkVerseReferences` or `esvPassageUrl`, and `frontend/assets/js/evidence-list.js` links each row verse with `esvPassageUrl` | Public text helpers, Essay and response pages, Historiography pages, Collections, About and resources pages, Evidence and challenge pages, Timeline | A typed reference stays plain on one page type, or two address builders drift apart |
