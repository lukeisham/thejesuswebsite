# Public components

Shared styles for the parts of the public site: cards, buttons, tables, badges, icons, toasts, the sidebar, the cookie banner and the footer, so that every page gets the same look.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Class names on page elements | element | Public page shell, Site chrome scripts, Public routing, Public DOM helpers |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `toast`, `toast-container`, `toast--visible` | class | Public DOM helpers (toast script) |
| `cookie-consent`, `cookie-consent__text`, `cookie-consent__actions`, `cookie-consent__accept`, `cookie-consent__decline` | class | Site chrome scripts (cookie script) |
| `sidebar--open`, `sidebar--closed`, `nav-item--active` | class | Public routing (sidebar script) |
| `.filter-bar`, `.filter-bar__chips`, `.filter-bar__toggle`, `.filter-bar__toggle-label` | `class` | Evidence records, Debate and historiography records |
| `.next-page` | `class` | Evidence and challenge pages, Essay and response pages, News and blog pages, Historiography pages, About and resources pages, Wikipedia list |
| `.figure-align-left`, `.figure-align-right`, `.figure-standard`, `.fig-number`, `.figure-caption`, `.figure-credit` | `class` | Evidence and challenge pages, Essay and response pages, Historiography pages, News and blog pages, Public figures, Public text helpers |
| `.card-thumbnail`, `.card-thumbnail--empty` | `class` | Essay and response pages, Historiography pages, Public DOM helpers |
| `.verse-tooltip` | `class` | ESV verses |
| `.pull-quote` | `class` | Public text helpers |
| `.view-switch`, `.view-switch__item`, `.view-switch__separator`, `.view-switch__item--unbuilt` | `class` | Evidence records, Public search page, Arbor, Diagram pictures |
| `.footer__center`, `.diagram-controls` | `class` | Timeline, Arbor, Maps |
| `[data-zoom-step]` | `element` | Timeline, Arbor, Maps |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-public-components.test.js` covers rows 1, 2, 4 and 5 by text scan, and `api/tests/guide-esv-api.test.js` covers row 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The figure placement classes in `frontend/assets/css/components/figures.css` are the whole placement set: `.figure-standard` is the standard box, `.figure-align-left` and `.figure-align-right` set a figure's side (floated, or in flow in the two-column journal body), and no dead placement class remains. A figure is a standard box or a side float, never both | Public figures, Public text helpers, Evidence and challenge pages | A figure renders unplaced, or a dead class invites a second placement rule |
| 2 | `.card-thumbnail` is the list-thumbnail box on essay, response and historiography cards and `.card-thumbnail--empty` is its placeholder empty state, the same box a thumbnail takes, so a record with no thumbnail keeps the layout of one that has | Essay and response pages, Historiography pages, Public DOM helpers | Cards shift between rows, or a missing thumbnail collapses the card |
| 3 | Each page that loads `frontend/assets/js/main.js` links `frontend/assets/css/components/toasts.css` and `frontend/assets/css/components/verse-tooltip.css` | Site chrome scripts | A toast or the verse tooltip shows with no layout, or a long passage cannot scroll |
| 4 | Each page whose script calls `renderRichText` links `frontend/assets/css/components/quotes.css` | Evidence and challenge pages, Essay and response pages, Historiography pages, News and blog pages | A block quote reads as a normal paragraph, and a pull quote has no rules |
| 5 | The sidebar toggle is fixed over the top-left of the page, so below `768px` `frontend/assets/css/layout/navigation.css` pads the top of the main element while the sidebar is closed, and the toggle and both clearances read `--sidebar-toggle-size` | Site chrome scripts | The menu button covers the first heading or control of every page on a phone |
