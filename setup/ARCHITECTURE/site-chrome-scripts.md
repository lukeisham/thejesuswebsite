# Site chrome scripts

Scripts that every public page loads once: sidebar and menu wiring, the footer, the breadcrumb trail, the cookie banner and its page-view consent, the SEO tags of the detail pages, and the site-name patch.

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

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `setSEO` | `export` | Evidence and challenge pages, Essay and response pages, News and blog pages, Collections, Historiography pages, About and resources pages |
| `loadWholeListOnPrint` | `export` | Essay and response pages, News and blog pages, Historiography pages, Evidence and challenge pages, Wikipedia list |
| `print:prepare` | `global` | Resource records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `initSidebar`, `initHamburger` | `export` | Public routing |
| `initLazyLoad`, `showToast`, `resetAiDeclarationOnReload` | `export` | Public DOM helpers |
| `recordPageView`, `recordWebVitals`, `getSiteSettings`, `get`, `set` | `export` | Public data access |
| `initEsvLinkGuard`, `initEsvVerseTooltip` | `export` | ESV verses |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-site-chrome-scripts.test.js` covers rows 1 to 4 by text scan. `frontend/tests/breadcrumb-trail.test.js` covers how row 4 chooses a trail.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `cookies.js` applies the classes `cookie-consent`, `cookie-consent__text`, `cookie-consent__actions`, `cookie-consent__accept` and `cookie-consent__decline`, and `frontend/assets/css/components/cookie-consent.css` defines each of them | Public components | The consent banner shows with no layout, or its buttons have no style |
| 2 | `frontend/news-and-blog/news/index.html` loads the cookie banner entry script before its other module scripts. Why: module scripts run in page order, and the banner text is the largest item on a first visit | News and blog pages | The banner draws late and the page fails its load budget |
| 3 | Before the footer `Print` button opens the print dialog, `footer.js` sends `print:prepare` on `document` and waits for each promise given to its `detail.waitUntil`. A page that loads its list in batches answers through `loadWholeListOnPrint`, which loads pages until none remain. Its `loadPage` resolves true on a loaded page and false on a failed one, and a call during a scroll load awaits that load. A rejected promise prints nothing | Resource records, Essay and response pages, News and blog pages, Historiography pages, Evidence and challenge pages, Wikipedia list | A print holds only the entries the reader had scrolled to |
| 4 | Every public page with a `breadcrumbs` element loads the main entry script, and the last crumb of its default trail has the classes `breadcrumb-item` and `current`. `breadcrumb-trail.js` then draws the trail of the page the visitor came from. A direct visit and a sidebar or footer link keep the default. A click on a new-tab link to this site gives it the opener relation, so the new tab has the trails | Every module that draws a trail, Publishing | A page keeps its fixed trail, whatever path the visitor took |
