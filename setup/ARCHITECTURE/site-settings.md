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
| `site_settings` | `table` | Publishing |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `runUpdate` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError` | `export` | Server core |
| `AdminAuth`, `AdminAuth.requireSession` | `global` | Admin API client |
| `Admin`, `Admin.api`, `AdminLayout` | `global` | Admin shell |
| `Admin.Credentials` | `global` | Credentials |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-site-settings.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The default title, description and image in `frontend/assets/js/utils/site-meta.js` equal the values that `database/schema.sql` inserts into `site_settings` | Site chrome scripts, Database | A saved setting replaces nothing, because the script swaps only an exact copy of a default |
| 2 | The fields `title`, `description` and `og_image` keep these names in the model, the static page reader and the public patch script | Publishing, Site chrome scripts | A saved value is ignored and the page keeps its default |
| 3 | The settings page loads `passkey.js` before `admin-credentials.js` | Sign-in, Credentials | The page loads, and adding a passkey fails only when the admin presses the button |
