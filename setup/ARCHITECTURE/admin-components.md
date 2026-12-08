# Admin components

Gives admin pages the same toast message as the public site, so a save or an error shows the same way on both sides. It also holds the shared admin component styles.

## 1. Receives

None.

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `showToast` | `global` | Arbor, Resource records, Timeline, Uploads and images, Wikipedia list |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `showToast` | `export` | Public DOM helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-admin-components.test.js` covers rows 1 and 2 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | An admin page that calls `showToast`, directly or in a script it loads, also loads the toast bridge admin-toasts.js. A page that loads the bridge also links `admin/assets/css/admin-components/toasts.css` | Admin pages and editors | The call does nothing and shows no error, because `showToast` is not defined in admin |
| 2 | `admin/assets/css/admin-components/toasts.css` has a rule for each class that `frontend/assets/js/utils/toasts.js` applies. Admin pages load no public stylesheet (D-017) | Public DOM helpers | A new part of the toast shows unstyled in the admin only |
