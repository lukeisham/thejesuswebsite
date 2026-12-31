# API wiring

Assembles the server from the feature modules, so that every request meets the shared guards before it reaches a feature.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `PORT`, `ADMIN_DEV_BYPASS`, `NODE_ENV` | `user action` | Process environment and the `.env` file |
| HTTP requests | `service` | Outside (nginx, or `dev-proxy.js` on a development computer) |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/server.js` | `service` | Deploy and server |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `api/routes/evidence.js` | `export` | Evidence records |
| `api/routes/essays.js` | `export` | Essay records |
| `api/routes/popular-challenges.js`, `api/routes/academic-challenges.js`, `api/routes/historiography.js`, `api/routes/responses.js` | `export` | Debate and historiography records |
| `api/routes/blog-posts.js`, `api/routes/news-articles.js` | `export` | News and blog records |
| `api/routes/identifiers.js`, `api/routes/resources.js`, `api/routes/manuscripts.js`, `api/routes/id-index.js` | `export` | Resource records |
| `api/routes/map-labels.js` | `export` | Map labels |
| `api/routes/sites.js` | `export` | Archaeological sites |
| `api/routes/witnesses.js`, `api/routes/apologetics.js`, `api/routes/world-events.js` | `export` | Document records |
| `api/routes/arbor.js` | `export` | Arbor |
| `api/routes/mmdd.js` | `export` | MMDD |
| `api/routes/maps.js` | `export` | Maps |
| `api/routes/timeline.js` | `export` | Timeline |
| `api/routes/wikipedia.js` | `export` | Wikipedia list |
| `api/routes/esv.js` | `export` | ESV verses |
| `api/routes/analytics.js` | `export` | Analytics |
| `api/routes/performance.js` | `export` | Performance and caching |
| `api/routes/collections.js` | `export` | Collections |
| `api/routes/diagrams.js` | `export` | Diagram pictures |
| `api/routes/sources.js` | `export` | Sources |
| `api/routes/footnote-notes.js` | `export` | Footnote notes |
| `api/routes/site-settings.js` | `export` | Site settings |
| `api/routes/uploads.js`, `api/routes/pictures.js` | `export` | Pictures |
| `api/routes/auth.js`, `api/routes/passkey.js`, `api/routes/dev-bypass.js`, `api/routes/editors.js`, `api/routes/agent-network.js` | `export` | Sign-in |
| `api/services/record-saves.js`, `api/routes/record-saves.js` | `export` | Save records |
| `api/services/page-sync.js`, `writeMissingPages` | `export` | Publishing |
| `api/routes/deploy-webhook.js`, `api/routes/deploy-status.js` | `export` | Deploy and server |
| `api/routes/search.js` | `export` | Search |
| `api/routes/content.js` | `export` | Content index |
| `api/routes/publish.js` | `export` | Publishing |
| `api/routes/site-pages.js`, `api/routes/redirects.js` | `export` | Publishing |
| `api/routes/page-cards.js` | `export` | Publishing |
| `loadEnv`, `validateProdEnv` | `export` | Configuration |
| `rateLimit`, `ERRORS`, `api/middleware/security-headers.js`, `reuseTerms` | `export` | Server core |
| `startAnalyticsPruning` | `export` | Analytics |
| `countAll` | `export` | Sign-in |
| `startNewsArchiving` | `export` | News and blog records |
| `deploy/nginx.conf` | `service` | Deploy and server |
| `express` | `service` | Outside (npm package) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-api-wiring.test.js` covers rows 1 to 6 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The `/uploads` and `/pictures` routers, both owned by Pictures, mount before the global JSON body parser; the upload router reads the raw binary body under its own limit, larger than the global JSON limit and no larger than the picture size cap the route enforces | Pictures | An image over the global body limit is refused before the upload route reads it, or an oversize body is buffered whole |
| 2 | Each router in `api/routes/` is mounted, and its file is in the Uses table | The modules that own the routes | A new route file answers 404 on every call |
| 3 | `ecosystem.config.js` starts `api/server.js`. Its health route answers on the port that `scripts/pm2-apply.js` polls and that `location /api/` in `deploy/nginx.conf` proxies to | Deploy and server | A deploy reports a dead server as the fault, or every `/api` call fails after a port change |
| 4 | The dev login mounts only when `ADMIN_DEV_BYPASS` is `1`, and the process exits if `NODE_ENV` is `production` | Sign-in | A stray environment value opens the admin on the live site |
| 5 | `api/server.js` mounts `/manuscripts` behind `publicReadLimit`, beside `/resources` and `/identifiers`; the admin read and writes still pass through `requireAuth` in `api/routes/manuscripts.js` | Resource records | The public manuscripts list is unrate-limited, or an unmounted router answers 404 on every call |
| 6 | The binary upload body limit in `deploy/nginx.conf` for the exact upload location is no smaller than the cap the upload route accepts, so nginx never refuses a picture the route would take (Deployment guide) | Pictures, Deploy and server | A near-limit picture uploads locally and is refused live with no route error |
| 7 | A deploy stops the API with a signal, `api/server.js` then finishes the requests in hand, and `ecosystem.config.js` gives it `kill_timeout` of 30 seconds to do so. Guide test: `api/tests/deploy-status.test.js` | Deploy and server, Pictures | An upload that is running during a deploy is killed and answers 502 |
