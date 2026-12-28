# Public DOM helpers

Shared helpers for building and changing the public pages: escaping, safe links, templates, event delegation, toasts, announcements and timing. Every page builds its markup through these, so escaping and link checks are the same on every page.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `escapeHTML` | `export` | Public text helpers, Timeline, Public figures, Essay and response pages, Historiography pages, Resource records, Collections |
| `safeHref` | `export` | About and resources pages, Evidence and challenge pages, News and blog pages, Public text helpers, Wikipedia list, Document records, Resource records, Collections, Archaeological sites |
| `creditParts` | `export` | Public figures |
| `renderCredit` | `export` | Archaeological sites, Document records |
| `createElement`, `batchWrite` | `export` | Arbor, Maps, Timeline |
| `delegate` | `export` | About and resources pages, Arbor, Essay and response pages, Evidence and challenge pages, Historiography pages, Maps, News and blog pages, Timeline, Wikipedia list |
| `debounce`, `throttle` | `export` | Arbor, Public search page, Timeline |
| `announce` | `export` | Timeline, MMDD viewer |
| `initLazyLoad` | `export` | Site chrome scripts |
| `noteFailedRequest` | `export` | Admin components, Public data access |
| `requireNode` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages, Collections |
| `html`, `raw` | `export` | About and resources pages, Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages, Public search page, Public text helpers, Wikipedia list, Collections, Resource records, Archaeological sites |
| `safeJoin` | `export` | Public search page, Wikipedia list, Collections, Resource records, Archaeological sites, About and resources pages |
| `renderSnippet` | `export` | Public search page |
| `renderCard` | `export` | Essay and response pages, Historiography pages, Collections |
| `renderBadge` | `export` | Essay and response pages, Evidence and challenge pages, Historiography pages, News and blog pages, Public search page, Timeline |
| `showToast` | `export` | About and resources pages, Admin components, Arbor, ESV verses, Essay and response pages, Evidence and challenge pages, Historiography pages, Maps, News and blog pages, Public search page, Site chrome scripts, Timeline, Wikipedia list, Collections, Map labels, Resource records, Document records, Archaeological sites, MMDD viewer |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-dom-helpers.test.js` covers row 1 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | No file defines its own escapeHTML or esc function. Escaping comes from `escape-html.js` only | Every page script, and the admin editor | A local copy misses a character, and database text is written into the page unescaped |
| 2 | A URL in an `href` goes through `safeHref`, never through `escapeHTML`, because escaping does not stop a javascript: URL | Every module that puts a database URL in a link | An unsafe link renders on the page and runs when a reader clicks it |
| 3 | `showToast` is the only way a page shows a failure (D-058). Every error toast stays open and has a Copy button. The copied report holds the message, `details`, page, time and recent failed requests | Every public page module | A second display looks and behaves differently, and a reader cannot copy the cause |
