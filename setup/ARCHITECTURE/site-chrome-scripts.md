# Site chrome scripts

Every public page behaves the same way, so that a reader always knows where they are and keeps control of what the site records about them.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `DOMContentLoaded` event | `snapshot` | Browser |
| Paint, layout-shift and input timings from `PerformanceObserver` | `snapshot` | Browser |
| `popstate` event (back and forward buttons) | `user action` | Browser |
| Clicks on links | `user action` | Visitor |
| The address of the page before, in `document.referrer` | `snapshot` | Browser |
| `breadcrumb_trails` and `breadcrumb_menu_target` keys in browser session storage | `snapshot` | Browser session storage |
| `cookie_consent` key in browser storage | `snapshot` | Browser storage |
| `cookie_consent_seen` key in browser session storage | `snapshot` | Browser session storage |
| `next-page`, `previous-page` and `retry-load` clicks, and the `page` value of the address | `user action` | Visitor |
| The scroll position under `list_scroll`, read only on a Back or Forward visit | `snapshot` | Browser session storage |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `setSEO` | `export` | Evidence and challenge pages, Essay and response pages, News and blog pages, Collections, Historiography pages, About and resources pages |
| `createPagedList` | `export` | Essay and response pages, News and blog pages, Historiography pages, Evidence and challenge pages, Wikipedia list, About and resources pages, Resource records, Archaeological sites, Map labels |
| `sliceRows` | `export` | Essay and response pages, Evidence and challenge pages, About and resources pages, Archaeological sites, Map labels |
| `PAGE_SIZE` | `export` | Resource records |
| `copyToClipboard` | `export` | About and resources pages |
| `copy:prepare` | `global` | Diagram pictures |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `initSidebar`, `initHamburger` | `export` | Public routing |
| `isBackForwardVisit` | `export` | Public routing |
| `initLazyLoad`, `showToast` | `export` | Public DOM helpers |
| `recordPageView`, `recordWebVitals`, `getSiteSettings`, `get`, `set` | `export` | Public data access |
| `initEsvLinkGuard`, `initEsvVerseTooltip` | `export` | ESV verses |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-site-chrome-scripts.test.js` covers rows 1 to 4 and 5 by text scan. `frontend/tests/breadcrumb-trail.test.js` covers how row 4 chooses a trail.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `cookies.js` applies the classes `cookie-consent`, `cookie-consent__text`, `cookie-consent__actions`, `cookie-consent__accept` and `cookie-consent__decline`, and `frontend/assets/css/components/cookie-consent.css` defines each of them | Public components | The consent banner shows with no layout, or its buttons have no style |
| 2 | `frontend/news-and-blog/news/index.html` loads the cookie banner entry script before its other module scripts. Why: module scripts run in page order, and the banner text is the largest item on a first visit | News and blog pages | The banner draws late and the page fails its load budget |
| 3 | Before the footer `Print` button opens the print dialog, `footer.js` sends `print:prepare` on `document` and waits for each promise given to its `detail.waitUntil`. A list page shows 25 rows at a time through `createPagedList`, which answers by drawing the whole list and draws the page again after printing. A rejected promise prints nothing | Resource records, Essay and response pages, News and blog pages, Historiography pages, Evidence and challenge pages, Wikipedia list, About and resources pages, Archaeological sites, Map labels | A print holds only the 25 rows on screen |
| 4 | Every public page with a `breadcrumbs` element loads the main entry script, and the last crumb of its default trail has the classes `breadcrumb-item` and `current`. `breadcrumb-trail.js` then draws the trail of the page the visitor came from, if that page is in the same section (Diagrams, Maps, Timeline and Search each stand apart from Evidence), and never two crumbs to one page. A direct visit, a reload and a sidebar, footer or view switch link keep the default. A click on a new-tab link to this site gives it the opener relation, so the new tab has the trails | Every module that draws a trail, Publishing | A page keeps its fixed trail, whatever path the visitor took |
| 5 | When a reader clicks `Copy page contents`, `footer.js` sends `copy:prepare` on `document`. A page that passes text to `detail.supply` copies that text, and every other page copies its body without navigation and footer | Diagram pictures | A diagram copies its bare drawn words, with no list and no credit |
