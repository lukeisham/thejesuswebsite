# Admin components

Gives admin pages the same toast message as the public site, so a save or an error shows the same way on both sides. It also holds the shared admin component styles.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `showToast` | `global` | Admin editor parts, Admin shell, Arbor, Debate and historiography records, Essay records, Evidence records, News and blog records, Pictures, Resource records, Site settings, Timeline, Wikipedia list, Map labels, MMDD, Diagram pictures |
| `noteFailedRequest`, `admin-toasts-ready` | `global` | Admin API client |
| `.admin-form-card--stacked` | `class` | Admin editor parts |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `showToast`, `noteFailedRequest` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-admin-components.test.js` covers rows 1 to 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | An admin page that calls `showToast`, directly or in a script it loads, also loads the toast bridge admin-toasts.js. A page that loads the bridge also links `admin/assets/css/admin-components/toasts.css` | Admin pages and editors | The call does nothing and shows no error, because `showToast` is not defined in admin |
| 2 | `admin/assets/css/admin-components/toasts.css` has a rule for each class that `frontend/assets/js/utils/toasts.js` applies. Admin pages load no public stylesheet (D-017) | Public DOM helpers | A new part of the toast shows unstyled in the admin only |
| 3 | `.admin-form-card--stacked` is defined in `admin/assets/css/admin-components/forms.css`, which `admin/assets/css/admin.css` imports for every page | Admin editor parts | A mounted Images or Bibliography card touches the card above it on a page that links no editor sheet |
| 4 | The Pictures page loads the toast bridge `admin/assets/js/admin-toasts.js` and links `admin/assets/css/admin-components/toasts.css`, because the library, picker, insert flow and Pictures page report upload and delete failures through `showToast` | Pictures | A refused upload or delete on the Pictures page fails silently |
