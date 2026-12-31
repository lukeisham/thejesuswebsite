# Public routing

Reads the page address and runs the sidebar and mobile menu on every public page, so that navigation highlights and opens the same way everywhere.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `window.location` | `snapshot` | Browser address bar |
| The `navigation` entry of `performance`, which tells a Back or Forward visit from a new one | `snapshot` | Browser |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `getParams`, `getSegment` | `export` | About and resources pages, Essay and response pages, Evidence and challenge pages, Historiography pages, Maps, News and blog pages, Public search page, Collections, Document records, Archaeological sites |
| `pushState` | `export` | Evidence and challenge pages |
| `isBackForwardVisit` | `export` | Site chrome scripts |
| `initSidebar`, `initHamburger` | `export` | Site chrome scripts |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-routing.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The sidebar marks the current page with `nav-item--active`, and the mobile menu opens with `sidebar--open`. From 768px the stylesheet shows the menu open unless it has `sidebar--closed`, so the first paint has the final layout. The stylesheets under `frontend/assets/css/` define these class names | Public components (navigation styles) | The current page is not highlighted, or the menu never opens on a phone |
| 2 | `initSidebar` adds the Admin menu item (`nav-item--admin`), and no public HTML file holds it. Why: AI tools that read raw HTML list it as a section of the site | Public page shell (the HTML files) | AI tools list Admin as a section of the site, or visitors lose the Admin link |
| 3 | A page whose menu item is not its parent path names it in the data-nav attribute of `<body>` (`dataset.nav`), and the value is the `href` of a link in that page's sidebar. `frontend/evidence/list.html` names Search | Public page shell (the HTML files), Evidence records | The menu marks Evidence, or nothing, instead of the item the page belongs to |
