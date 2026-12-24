# Site chrome scripts

Scripts that every public page loads once: sidebar and menu wiring, the footer, the cookie banner and its page-view consent, the SEO tags of the detail pages, and the site-name patch.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `DOMContentLoaded` event | `snapshot` | Browser |
| `popstate` event (back and forward buttons) | `user action` | Browser |
| `cookie_consent` key in browser storage | `snapshot` | Browser storage |
| `cookie_consent_seen` key in browser session storage | `snapshot` | Browser session storage |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `setSEO` | `export` | Evidence and challenge pages, Essay and response pages, News and blog pages, Collections, Historiography pages, About and resources pages |
| `print:prepare` | `global` | Resource records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `initSidebar`, `initHamburger` | `export` | Public routing |
| `initLazyLoad`, `showToast`, `resetAiDeclarationOnReload` | `export` | Public DOM helpers |
| `recordPageView`, `getSiteSettings`, `get`, `set` | `export` | Public data access |
| `initEsvLinkGuard`, `initEsvVerseTooltip` | `export` | ESV verses |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-site-chrome-scripts.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `cookies.js` applies the classes `cookie-consent`, `cookie-consent__text`, `cookie-consent__actions`, `cookie-consent__accept` and `cookie-consent__decline`, and `frontend/assets/css/components/cookie-consent.css` defines each of them | Public components | The consent banner shows with no layout, or its buttons have no style |
| 2 | `frontend/news-and-blog/news/index.html` loads the cookie banner entry script before its other module scripts. Why: module scripts run in page order, and the banner text is the largest item on a first visit | News and blog pages | The banner draws late and the page fails its load budget |
| 3 | Before the footer `Print` button opens the print dialog, `footer.js` sends `print:prepare` on `document` and waits for each promise given to its `detail.waitUntil`. A page that loads its list in batches gives one for the rest of the list. A rejected promise prints nothing | Resource records | A print holds only the entries the reader had scrolled to |
