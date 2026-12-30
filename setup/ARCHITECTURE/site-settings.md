# Site settings

Holds the site name, description and sharing image, so that the admin changes the branding in one place, and gathers the account controls on the same page.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `title`, `description`, `og_image` in a `req` body | `route` | Signed-in admin |
| Save Settings button | `user action` | Admin on the settings page |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/site-settings.js` | `export` | API wiring |
| `GET /site-settings` | `route` | Public data access |
| `site_settings` | `table` | Pictures, Publishing, Save records |
| `settings:owner` | `global` | Sign-in |
| `settings:ready` | `global` | Save records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `runUpdate` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError` | `export` | Server core |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `Admin`, `Admin.api`, `AdminLayout` | `global` | Admin shell |
| `Admin.Credentials` | `global` | Sign-in |
| `admin/assets/js/admin-editors.js` | `export` | Sign-in |
| `GET /auth/me` | `route` | Sign-in |
| `admin/assets/js/admin-recent-saves.js` | `export` | Save records |
| `AdminImagePicker` | `global` | Pictures |
| `showToast` | `global` | Admin components |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-site-settings.test.js` covers rows 1 to 6 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The default title, description and image in `frontend/assets/js/utils/site-meta.js` equal the values that `database/schema.sql` inserts into `site_settings` | Site chrome scripts, Database | A saved setting replaces nothing, because the script swaps only an exact copy of a default |
| 2 | The fields `title`, `description` and `og_image` keep these names in the model, the static page reader and the public patch script | Publishing, Site chrome scripts | A saved value is ignored and the page keeps its default |
| 3 | The settings page loads `passkey.js` before `admin-credentials.js` | Sign-in | The page loads, and adding a passkey fails only when the admin presses the button |
| 4 | The settings page loads `admin-editors.js` and fires `settings:owner` only for the owner (`me.owner`) | Sign-in | The owner sees no editors section, or an editor sees controls that answer 403 |
| 5 | The sharing image `og_image` is chosen or uploaded through the Pictures picker (`AdminImagePicker.mount`) on the settings page and saved with the settings form; a legacy external URL or `/assets/` path already stored is shown as the current value until it is replaced or cleared, never registered by being shown. `site_settings` is exposed to Pictures for the usage scan over `og_image` | Pictures, Publishing | The sharing image bypasses the registry, a legacy value vanishes on open, or the usage scan misses the site picture |
| 6 | The number of evidence records is one number in the head and text of `frontend/index.html`, the default description in `frontend/assets/js/utils/site-meta.js`, and the description and home page seeds in `database/schema.sql`. A change to the number also needs a migration for the stored rows | Site chrome scripts, Database, Public page shell | Pages, search results and shared links give different totals |
| 7 | The description tags in the head of a page give one text, and each total that a page states equals the published total. `api/scripts/check-site-claims.js`, run by hand with `--live`, compares the live site | Public data access, Publishing | A published record makes the stated total wrong, and no repo test can see it |
| 8 | The saved `description` in `site_settings` equals the default in the pages, because the patch script writes the saved one over it. The same `--live` run compares them | Site chrome scripts | Browsers and crawlers that run scripts read one description, and other readers read another |
