# Public page shell

Gives visitors the site's front door and fixed pages, kept honest and valid, so that nobody arrives at a broken or misleading page.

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

Guide test: `api/tests/guide-public-page-shell.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `api/scripts/stamp-about-dates.js` writes the file under `frontend/assets/data/` that has the name `about-dates.json`, which `getAboutDates` in `frontend/assets/js/api.js` fetches from /assets/data/ for `frontend/assets/js/about.js` | Public data access | The About page loses its Created and Edited line, and the console warns that the file could not load |
| 2 | The root location in `deploy/nginx.conf` answers an unknown URL with status 404 and serves the 404 page as the body, through an error page set in that location. The one location that may stand between is the redirect fallback (Publishing guide, row 22), which answers each miss with the same page and status. No other location block matches the 404 page's path, so the internal redirect reaches it | Routing (`deploy/nginx.conf`) | An unknown URL returns status 200 with the 404 page, and search engines index it as a real page |
| 3 | The hero image in `frontend/index.html` carries the real size of its JPEG, the preload link repeats the `srcset` and `sizes` of the hero source, and each file in the `srcset` has the stated width | None | The page jumps when the hero loads, or the hero downloads twice |
