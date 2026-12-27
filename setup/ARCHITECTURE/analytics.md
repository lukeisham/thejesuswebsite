# Page-view analytics

Page loads of visitors (human or agent) who have not declined tracking become statistics about readers, which the admin reads.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `page`, `referrer`, `session_id`, `touch` | `route` | Public data access |
| `user-agent` request header | `route` | Visitor |
| `page`, `lcp_ms`, `cls`, `inp_ms` | `route` | Public data access |
| `req.ip` | `route` | Deploy and server (nginx) |
| `GeoLite2-Country-Blocks-IPv4.csv`, `GeoLite2-Country-Locations-en.csv` | `snapshot` | Outside (MaxMind), placed on the server by hand |
| `data-days` range chip | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/analytics.js` | `export` | API wiring |
| `startAnalyticsPruning` | `export` | API wiring |
| `POST /analytics` | `route` | Public data access |
| `POST /analytics/web-vitals` | `route` | Public data access |
| `getWebVitals`, `windowStart` | `export` | Performance and caching |
| `web_vitals` | `table` | Performance and caching |
| `api/scripts/import-geoip.js` | `export` | Deploy and server |
| `geoip_blocks` | `table` | Deploy and server |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `Admin`, `AdminLayout`, `AdminAuth` | `global` | Admin shell, Admin API client |
| `db`, `pickWritable` | `export` | Configuration, Database access |
| `requireAuth`, `rateLimit`, `ERRORS`, `sendError`, `sendValidationError` | `export` | Server core |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-analytics.test.js` covers these rows, by number. `api/tests/guide-modules.test.js` covers sections 1 to 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The browser records a view only through `recordPageView()` (JS-5), and `recordPageViewIfAllowed()` is its only caller. Speed values go only through `recordWebVitals()`, called from `watchWebVitalsIfAllowed()` | Site chrome scripts (`frontend/assets/js/main.js`) | Views count twice, or the route ignores new fields |
| 2 | The browser sends `page`, `referrer`, `session_id` and `touch`, and the route reads no other body field. It derives the other values from the request. `POST /analytics/web-vitals` reads only `page`, `lcp_ms`, `cls` and `inp_ms` | Public data access | A new client field is dropped |
| 3 | The client cuts `page` and `referrer` to the caps in `MAX_FIELD_LENGTHS`, and its session ID fits the `session_id` cap | Public data access | The route answers 400, the client does not read the reply, and the view is lost |
| 4 | `POST /analytics` and `POST /analytics/web-vitals` are public, each with its own rate limit (D-293). Every `GET` route of this module mounts `requireAuth` (API-5) | Server core | An open read route shows visitor data to anyone |
| 5 | No IP address reaches the database, raw or hashed. The route reads `req.ip` only for the country lookup. `api/server.js` sets `trust proxy` to 1 behind nginx | API wiring, Deploy and server | A stored hash of an IPv4 address can be reversed. Without `trust proxy`, `req.ip` is the proxy address and the country is empty |
| 6 | `deploy.sh` fills `geoip_blocks` with `npm run import-geoip` from the two GeoLite2 files in the API folder `data/geoip`. `api/services/geoip.js` reads only that table | Deploy and server | The country stays empty |
| 7 | `recordPageViewIfAllowed()` returns before `recordPageView()` when `getConsent()` is `false`. `watchWebVitalsIfAllowed()` checks before it watches and again before it sends. No choice yet, or accept, records | Site chrome scripts | A declined visitor is recorded |
| 8 | The `app.listen` callback in `api/server.js` calls `startAnalyticsPruning()`, which deletes `analytics` and `web_vitals` rows older than `RETENTION_DAYS` at once and then daily, in the server process | API wiring | The table grows without limit |
| 9 | Bots are recorded with `is_bot` set. Each human statistic filters with `HUMAN`. `getBotStats()` counts bots, and `getRecent()` lists them. A bot's speed measurement is not stored, so `web_vitals` needs no filter | None (inside this module) | Crawlers count as visitors |
| 10 | The dashboard reads through `Admin.api.get()`, and the routes return the keys that `admin/assets/js/analytics.js` renders | Admin API client | A renamed key gives an empty card |
| 11 | nginx loads `deploy/nginx-realip.conf` through a symlink made by hand (see `deploy/nginx.conf`), so `req.ip` is the visitor address | Deploy and server | `req.ip` is a Cloudflare edge address: the country is wrong, and visitors share the `POST /analytics` rate limit |
| 12 | `GET /analytics` sets one window start with `windowStart(days)`, passes it to the summary, top pages and referrers, and returns it as `since`. The dashboard uses that `since` for every other read | Admin API client | Cards and tables count different windows, so a day boundary splits them |
| 13 | The route stores at most `MAX_USER_AGENT_LENGTH` characters of the `user-agent` header, and the parsers read the whole header | None (inside this module) | One address can fill the disk with long headers |
| 14 | The privacy notice in `frontend/about.html` names what a view and a speed measurement store, the `RETENTION_DAYS` period and the effect of Decline | About and resources pages | Visitors get a false account of what the site keeps |
