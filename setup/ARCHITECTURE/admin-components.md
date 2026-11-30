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

Guide test: `api/tests/guide-admin-components.test.js` covers row 1 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | An admin page that calls `showToast`, directly or in a script it loads, also loads the toast bridge admin-toasts.js | Admin pages and editors | The call does nothing and shows no error, because `showToast` is not defined in admin |
