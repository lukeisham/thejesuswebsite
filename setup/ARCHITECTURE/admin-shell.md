# Admin shell

Builds the admin page frame and the helpers that every admin page shares: the sidebar and topbar, the dashboard, the shared request helper and the canvas zoom for the diagram editors. Each admin page starts from this frame.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `activeSection` | `export` | Record edit pages, one per section under `admin/` |
| `opts` | `export` | Diagram editors that create a canvas zoom |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `Admin` | `global` | Admin editor parts, Analytics, Arbor, Collections, Credentials, Debate and historiography records, Essay and response records, Evidence records, Maps, News and blog records, Resource records, Site settings, Sign-in, Sources, Timeline, Uploads and images, Wikipedia list |
| `AdminLayout` | `global` | Debate and historiography records, Essay and response records, Evidence records, News and blog records |
| `AdminCanvasZoom` | `global` | Arbor, Timeline |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `AdminHttp`, `AdminAuth` | `global` | Admin API client |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-admin-shell.test.js` covers row 1 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | An admin page that calls the `Admin` helper loads `admin.js`, directly or in a script it loads | Admin pages and editors | `Admin.api` is undefined, so the page shows no data and no error |
