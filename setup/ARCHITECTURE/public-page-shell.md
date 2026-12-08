# Public page shell

The hand-written public pages that are not generated from a template, and the two build scripts that keep the about page dates and the page markup valid.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| A visitor opens a page | user action | Browser |
| Git history of the about page | snapshot | Deploy and server (`deploy.sh`) |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `about-dates.json` | snapshot | Public data access (`frontend/assets/js/api.js`) |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-public-page-shell.test.js` covers row 1 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `api/scripts/stamp-about-dates.js` writes the file under `frontend/assets/data/` that has the name `about-dates.json`, which `getAboutDates` in `frontend/assets/js/api.js` fetches from /assets/data/ for `frontend/assets/js/about.js` | Public data access | The About page loses its Created and Edited line, and the console warns that the file could not load |
