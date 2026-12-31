# Admin shell

Every admin page looks and works the same way, so that the owner can manage the site without relearning each page.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `activeSection` | `export` | Admin pages |
| `title`, `backLinkHref`, `backLinkLabel`, `actions` | `export` | Admin pages one folder below `admin/` |
| `saveBtn`, `messages` | `export` | Record editors |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `Admin` | `global` | Admin editor parts, Analytics, Arbor, Collections, Debate and historiography records, Essay records, Evidence records, Maps, News and blog records, Pictures, Resource records, Sign-in, Site settings, Sources, Timeline, Wikipedia list, Map labels, Save records, Document records, Archaeological sites, MMDD, Performance and caching, Publishing, Diagram pictures |
| `AdminLayout.pinEditorActions` | `global` | Admin editor parts, Essay records, Evidence records, News and blog records, Debate and historiography records |
| `.admin-form-messages` | `class` | Evidence records |
| `AdminRecordList` | `global` | Evidence records |
| `AdminLayout` | `global` | Admin editor parts, Analytics, Collections, Debate and historiography records, Essay records, Evidence records, News and blog records, Pictures, Resource records, Site settings, Wikipedia list, Map labels, Document records, Archaeological sites, MMDD, Performance and caching, Publishing, Diagram pictures |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `AdminHttp`, `AdminAuth` | `global` | Admin API client |
| `showToast` | `global` | Admin components |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-admin-shell.test.js` covers rows 1 to 3, 5 and 6 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | An admin page that calls the `Admin` helper loads `admin.js`, directly or in a script it loads | Admin pages and editors | `Admin.api` is undefined, so the page shows no data and no error |
| 2 | `Admin.isHttpUrl` allows the same protocols as `safeHref` in `frontend/assets/js/utils/safe-url.js`, which admin pages must not load (D-017) | Public DOM helpers | An unsafe address becomes a link in the admin, or a safe one stops being a link |
| 3 | An admin page takes its sidebar from `AdminLayout` and holds no sidebar markup | Admin pages | A menu change reaches some pages and not others |
| 4 | A page that gives `AdminLayout.injectTopbar` an action with an `id` calls it before it looks up that id | Admin pages and editors | The lookup returns null, and the button does nothing |
| 5 | `NAV_ITEMS` in `admin/assets/js/admin-layout.js` holds a Manuscripts entry (`key: "manuscripts"`, `path: "manuscripts/index.html"`) beside Identifiers and Resources, and `admin/manuscripts/index.html` takes its sidebar from `AdminLayout` and holds no sidebar markup | Resource records | The Manuscripts backend is reachable only by typing its address, or its menu drifts from the other pages |
| 6 | `NAV_ITEMS` in `admin/assets/js/admin-layout.js` holds a Pictures entry (`key: "pictures"`, `path: "pictures/index.html"`), and `admin/pictures/index.html` takes its sidebar from `AdminLayout` with that key and holds no sidebar markup. There is no upload helper on `Admin`: picture upload is `AdminPictureLibrary.upload` in Pictures | Pictures | The Pictures page is reachable only by typing its address, or an editor uploads through a shell helper that bypasses the registry |
| 7 | Every record editor shows its Save, Publish and Cancel buttons in the top bar through `AdminLayout.pinEditorActions`: the editor scaffold calls it for its pages, and a page that wires its own buttons calls it itself | Admin editor parts, the record modules | One editor keeps Save at the foot of a long form, or its save error shows off screen |
| 8 | A record list page holds no code: it names its row of `admin/assets/js/admin-list-kinds.js` in `data-list`, and the shared record list draws it. Each key is an API path with admin list and delete routes, and a publish type. Guide test: `admin/tests/admin-record-list.test.js` | Every record module, Publishing | A new list copies the old code, or a button calls a route that does not exist |
| 9 | `AdminLayout.pinEditorActions` sets `--admin-form-messages-height` on the main element to the height of `.admin-form-messages`, and the editor toolbar sticks below that height. Guide test: `api/tests/guide-admin-shell.test.js` | Admin editor parts | The toolbar covers the start of a save error |
