# Admin shell

Builds the admin page frame and the helpers that every admin page shares: the sidebar and topbar, the dashboard, the shared request helper and the canvas zoom for the diagram editors. Each admin page starts from this frame.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `activeSection` | `export` | Admin pages one folder below `admin/` |
| `title`, `backLinkHref`, `backLinkLabel`, `actions` | `export` | Admin pages one folder below `admin/` |
| `opts` | `export` | Diagram editors that create a canvas zoom |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `Admin` | `global` | Admin editor parts, Analytics, Arbor, Collections, Credentials, Debate and historiography records, Essay records, Evidence records, Maps, News and blog records, Resource records, Site settings, Sources, Timeline, Uploads and images, Wikipedia list |
| `AdminLayout` | `global` | Collections, Debate and historiography records, Essay records, Evidence records, News and blog records, Resource records, Site settings, Wikipedia list |
| `AdminCanvasZoom` | `global` | Arbor, Timeline |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `AdminHttp`, `AdminAuth` | `global` | Admin API client |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-admin-shell.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | An admin page that calls the `Admin` helper loads `admin.js`, directly or in a script it loads | Admin pages and editors | `Admin.api` is undefined, so the page shows no data and no error |
| 2 | `Admin.isHttpUrl` allows the same protocols as `safeHref` in `frontend/assets/js/utils/safe-url.js`, which admin pages must not load (D-017) | Public DOM helpers | An unsafe address becomes a link in the admin, or a safe one stops being a link |
| 3 | An admin page takes its sidebar from `AdminLayout` and holds no sidebar markup. The guide test lists the pages that do not do this yet | Admin pages | A menu change reaches some pages and not others |
| 4 | A page that gives `AdminLayout.injectTopbar` an action with an `id` calls it before it looks up that id | Admin pages and editors | The lookup returns null, and the button does nothing |
