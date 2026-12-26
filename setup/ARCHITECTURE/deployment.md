# Deployment

Committed work reaches visitors and every working copy safely, so the live site and the code never drift apart.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `push` to `main` | `service` | GitHub, which runs `.github/workflows/deploy.yml` |
| `workflow_dispatch` | `service` | GitHub, started by `.github/workflows/promote-claude-branch.yml` |
| `SKIP_RESTART` | `service` | `api/routes/deploy-webhook.js`, which sets it before it runs `deploy.sh` |
| `FORCE_FULL_DEPLOY` | `user action` | A person at the VPS shell, as an environment variable |
| `scoring-export.json`, the Wikipedia ranking that the import reads | `snapshot` | `database/scoring-export.json` |
| `thejesuswebsite.db`, with its `geoip_blocks` rows | `table` | The production database |
| `package.json` and `package-lock.json` | `snapshot` | `api/` and `mcp-server/` |
| `GeoLite2-Country-Blocks-IPv4.csv` and `GeoLite2-Country-Locations-en.csv` | `snapshot` | `api/data/geoip/`, on the VPS |
| `DEPLOY_WEBHOOK_SECRET`, `ASSET_VERSION` and `HEALTH_TIMEOUT_MS` | `snapshot` | Process environment |
| `DEPLOY_ID`, the id of one deploy run | `snapshot` | `api/routes/deploy-webhook.js` |
| `deploy-status.json`, the result of the restart and health check | `snapshot` | `scripts/pm2-apply.js` |
| Health replies from `http://127.0.0.1:3000/health`, `http://127.0.0.1:3100/health` and `http://127.0.0.1:8901/health` | `service` | The API, MCP server and vector sidecar processes |
| `sitemap.xml`, whose addresses the warm-up requests and whose `<lastmod>` dates the IndexNow ping reads, and `llms.txt` and `robots.txt`, which the purge names | `snapshot` | The live site |
| `modules.json`, which the module map reads from `main` each time someone opens it | `snapshot` | `setup/ARCHITECTURE/modules.json`, through `https://raw.githubusercontent.com` |
| Replies from `gh`, the repository's settings on GitHub | `service` | GitHub, read by `api/scripts/check-github-settings.js` when a person runs it |
| `run_started_at` of the last successful `deploy.yml` run | `service` | GitHub, read by the `Ping IndexNow` step with `gh api` |
| `--db`, the database file that `api/scripts/apply-migrations.js` brings up to date and `api/scripts/check-schema.js` checks | `user action` | `deploy.sh`, or a person who runs the command on the VPS or the local copy |
| `DB_PATH`, the database that `api/scripts/check-schema.js` checks without `--db` | `snapshot` | Process environment |
| `API_PORT` and `PROXY_PORT` | `user action` | A person who runs `dev-proxy.js` on the local copy |
| `VPS_HOST`, `VPS_USER` and `VPS_SSH_KEY_PATH` | `user action` | A person who runs `scripts/sync-vector-sidecar.sh`, from the shell or `.env` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `wikipedia_article_signals` | `table` | Wikipedia list |
| `api/routes/deploy-webhook.js`, `api/routes/deploy-status.js` | `export` | API wiring |
| `deploy/nginx.conf` | `service` | API wiring |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `api/scripts/import-geoip.js` | `service` | Analytics |
| `api/server.js` | `service` | API wiring |
| `KNOWN_DRIFT`, `schemaDrift`, `pendingMigrations`, `applyMigration`, `prepareDatabase` | `export` | Database |
| `database/schema.sql` | `service` | Database |
| `wikipedia_articles` | `table` | Wikipedia list |
| `db` | `export` | Configuration |
| `ERRORS`, `sendError` | `export` | Server core |
| `gh` | `service` | Outside (GitHub's command line tool and API) |
| `Wikipedia algorithm/vector-sidecar/requirements.txt`, the sidecar's Python packages | `snapshot` | Wikipedia algorithm |
| `ssh` | `service` | Outside (SSH into the VPS, from `scripts/sync-vector-sidecar.sh`) |
| `https://api.cloudflare.com` | `service` | Outside (Cloudflare cache purge) |
| `https://api.indexnow.org` | `service` | Outside (IndexNow, which passes changed pages to Bing, Yandex and others) |
| `mcp-publisher` | `service` | Outside (the MCP Registry's publisher, from its GitHub releases) |
| `mcp-server/server.json` | `snapshot` | MCP server |
| `https://www.youtube-nocookie.com` | `service` | Outside (the video player that the page policy allows) |
| `https://www.esv.org` | `service` | Outside (ESV), probed by the ESV link guard under the page policy |
| `https://raw.githubusercontent.com` | `service` | Outside (the module list for the module map) |
| `https://github.com` | `service` | Outside (the file links on the module map) |

## 4. Cross-module behaviour

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Work flows to GitHub `main`, then to the VPS and back to the local copy. Nothing is live until it is on `main` and deployed. Why: only the code on the VPS has effect, which matters most for security and auth fixes | GitHub `main`, the VPS, the local copy | A fix stays local and the site stays unsafe |
| 2 | Every fix made directly on the VPS is mirrored into the local tree and pushed. Why: each deploy runs `git reset --hard origin/main` | The VPS working copy, the local tree | The next deploy erases the hot fix |
| 3 | The webhook runs `deploy.sh` with `SKIP_RESTART=1`, replies, then starts `scripts/pm2-apply.js` detached. Why: a pm2 restart inside `deploy.sh` kills the process that serves the webhook | `api/routes/deploy-webhook.js`, `deploy.sh`, `scripts/pm2-apply.js` | The deploy stops halfway and the workflow waits for a status that never comes |
| 4 | The order is: page generation, module preload links, stylesheet join, asset stamp, nginx reload (all inside `deploy.sh`), pm2 restart and health check, Cloudflare purge, the live header check, the IndexNow ping, then the warm-up of the cache. Why: the preload runs after the pages so that generated pages get the links, and before the stamp so that the stamp versions each link. The purge runs after the origin serves new content. The header check runs after the purge, or it reads old edge copies. The ping runs after the purge, so crawlers fetch new pages. The warm-up only reads, so it runs last | `deploy.sh`, `.github/workflows/deploy.yml`, Cloudflare | A link written after the stamp names an unversioned file, and the browser fetches every module twice. A purge that runs earlier lets the edge cache old bytes again |
| 5 | The workflow never has `continue-on-error`. A failed purge, restart, health check or live header check turns the job red on purpose. The warm-up and the IndexNow ping print a warning and never fail the job. Why: a red job is the only signal that the edge may hold old HTML | `.github/workflows/deploy.yml` | The edge serves old content and the job looks green |
| 6 | `api/scripts/version-assets.js` runs on the VPS working copy only, never in the committed tree. Why: each reset removes the stamp and the next deploy applies it again | `api/scripts/version-assets.js`, the VPS working copy | A stamp in the committed tree makes local dev and the diff noisy. A missing stamp on the VPS serves old JS and CSS (row 18) |
| 7 | `/etc/nginx/sites-available/thejesuswebsite` on the VPS is a symlink to `deploy/nginx.conf`. Why: `deploy.sh` reloads the file at that path and never copies the repo file there | The VPS nginx config, `deploy/nginx.conf` | A committed header change reloads "successfully" and has no effect |
| 8 | Only one deploy runs at a time: the workflow has a `concurrency` group, and the webhook returns 409 while a deploy runs. Why: two deploys would reset and restart over each other | `.github/workflows/deploy.yml`, `api/routes/deploy-webhook.js` | Two resets and restarts overlap, and the site can end in a half-updated state |
| 9 | Files ignored by git (most of `setup/`, `.env`, and the SQLite database files) never reach GitHub or the VPS. `.gitignore` lists the `setup/` files that are tracked. Why: the VPS gets the repository only | `.gitignore`, the VPS | A rule or script that lives in an ignored file does not exist in production |
| 10 | A push to a `claude/**` branch is merged into `main` by `.github/workflows/promote-claude-branch.yml`, after the `api/` tests and every `admin/` and `frontend/` test file pass, and then starts `deploy.yml` with `workflow_dispatch`. Why: a push made with the workflow token never triggers the `push` trigger of `deploy.yml`. The tests run with Python 3.14, which the syntax check needs | `.github/workflows/promote-claude-branch.yml`, `.github/workflows/deploy.yml` | The merge lands on `main` and no deploy runs |
| 11 | `scripts/pull-from-github.sh` only fast-forwards local `main`. A person runs it by hand, led by the sync-to-home skill (`setup/SKILLS/!SyncToHome/SKILL.md`). Why: a merge or a reset would overwrite local commits and edits | `scripts/pull-from-github.sh`, the sync-to-home skill | Local work is lost |
| 12 | The purge lists HTML only, as `files` and `prefixes`. It never uses purge_everything and never lists `/assets/`. Every top-level folder and page file of `frontend/` is in a list, or in the guide test's exception list with a reason. Why: Cloudflare keeps an HTML page for one day (D-070). A JS, CSS or image copy never goes stale, because its URL changes when it does | Cloudflare, `.github/workflows/deploy.yml` | A purge of everything makes the next visitor and the performance check wait for the VPS. A section that is missing from the list keeps its old HTML for up to a day |
| 13 | `deploy.sh` skips `npm install` for `api/` and `mcp-server/`, the GeoIP import and the Wikipedia scoring import when their input files are unchanged since that step last succeeded. `FORCE_FULL_DEPLOY=1` runs every step. The sitemap, missing AVIF picture copies, static pages, date stamps, data embedding and asset stamping always run. Why: they read the production database, and the reset restores their tracked outputs, so a skipped run would publish stale output. A step that fails is never recorded, so it runs again | `deploy.sh`, the production database | A skipped import keeps old data on the VPS, and no error appears |
| 14 | A cloud session runs `scripts/send-to-main.sh`. It pushes the committed work to a `claude/**` branch and waits until `origin/main` holds the commit, then prints the pull command, because the cloud cannot reach the dev machine. Luke runs `scripts/pull-from-github.sh` there, led by the sync-to-home skill. Why: only the dev machine can fast-forward its own working copy | `scripts/send-to-main.sh`, the dev machine | The cloud reports success while the dev machine stays behind `origin/main` |
| 15 | `.github/workflows/pages.yml` publishes `modules.html` as the index page, with `art-styles.html`, `illustrated-bibles.html`, `illustration-styles.html` and its script `illustration-lint.mjs` beside it, and no other file, to GitHub Pages. The module map reads `modules.json` from `main` when someone opens it, and its layer names match the Layers table of the app guide. The art styles page is plain HTML, and its thumbnails are picture files on the live site. The illustrated Bibles page has all its text in HTML, with one inline script that copies its search list of illustrators, and every period has a thumbnail that links to its source. The sources are Wikimedia Commons, the Internet Archive, TIPs, BibleProject, Everything But The House and Open Library. The illustration styles page has thumbnails from Wikimedia Commons and the live site. Its rules are static tables, and `illustration-lint.mjs` tests a pasted prompt against the rows of those tables and adds a button that copies a style's opening line and table (`api/tests/illustration-lint.test.js`). Each page links back to the repository on GitHub. Why: the module map stays current with no republish, and no other repository file reaches the Pages site (D-102, D-229, D-239, D-240, D-242, D-243, D-244, D-245) | GitHub Pages, `setup/ARCHITECTURE/modules.json`, the app guide, the pictures on the live site, Wikimedia Commons, the Internet Archive, TIPs, BibleProject, Everything But The House, Open Library | A page shows old or wrong content, a thumbnail breaks because its picture left the live site, the checker reads no rules, or Pages publishes the whole repository |
| 16 | `.github/workflows/check-modules.yml` runs `guide-modules.test.js` and `guide-deployment.test.js` on each push to `main`. Why: a direct push runs no other tests, and the module map reads `modules.json` from `main` | `api/tests/`, `setup/ARCHITECTURE/modules.json` | The module map shows a wrong list and nothing turns red |
| 17 | The ruleset on `main` blocks only deletion and force pushes. It never requires a pull request, a status check or a signed commit. Why: `Push main` in `.github/workflows/promote-claude-branch.yml` uses the workflow token, which cannot meet those rules, and a Dependabot merge goes to `main` too (D-108). `api/scripts/check-github-settings.js` holds the other GitHub settings | The Protect main ruleset on GitHub, `.github/workflows/promote-claude-branch.yml` | Every `claude/**` promotion stops at `Push main`, and `scripts/send-to-main.sh` only reports a time-out |
| 18 | `/assets/js/` and `/assets/css/` are cached immutable for a year, and `api/scripts/version-assets.js` changes their URLs at every deploy, in `src` and `href` tags and in the imports of scripts and inline scripts | `deploy/nginx.conf`, browsers | A deploy that skips the stamp serves old code from the browser cache for a year |
| 19 | Other `/assets/` files are cached immutable for a year at stable URLs, so a replaced image gets a new filename. The maps folder revalidates instead (Maps guide, row 4) | `deploy/nginx.conf`, browsers, Cloudflare | The old image stays in browsers and at the edge |
| 20 | HTML is `max-age=60` for browsers (D-013). A Cloudflare Cache Rule keeps a 200 page at the edge for one day (D-070), for every path outside `/api/`, `/admin/`, `/assets/`, `/uploads/` and `/mcp`, and stores no status of 400 or more. A second rule makes `/assets/` eligible by the origin header, except `/assets/data/` (D-081, D-082) | Cloudflare dashboard, `deploy/nginx.conf` | A longer browser time keeps old HTML after a deploy. A rule that stores errors serves one for a day |
| 21 | `/admin/` always revalidates, and authenticated API responses are `no-store` | `deploy/nginx.conf`, Server core | An editor sees an old admin page, or a shared cache holds private data |
| 22 | `/assets/data/` is `no-cache`, because a deploy rewrites its files at the same URL | `deploy/nginx.conf`, Public data access | Browsers keep old data for a year, such as the About page's Created and Edited line |
| 23 | Module preload links are written at deploy by `api/scripts/preload-modules.js`, only into the pages that `PRELOAD_PAGES` names, and no committed file holds the block (D-073 to D-075). A page type earns an entry only when its median LCP is at least 150 ms lower with the block in two sets of runs. The evidence detail page has no entry, measured with applied throttling (D-123, D-224) | Publishing, the public pages | A committed block names old stamps, or the links delay the first paint of a page that does not gain |
| 24 | In `api/` and `mcp-server/`, the root entry of `package-lock.json` lists the same ranges as `package.json` | The VPS, the dev machine | Each machine resolves a different version |
| 25 | Every folder with a `package.json` has an `install_dependencies` call in `deploy.sh` | The VPS | A new folder works on the dev machine and fails on the server with "Cannot find module" |
| 26 | A fix for a vulnerable package raises the lowest version in its `package.json` range to the fixed release. A new major version needs Luke's sign-off, as a new dependency does (SR-2) | `package.json`, `package-lock.json` | A rebuilt lock installs a vulnerable release, or a major version changes behaviour, and no test fails |
| 27 | A dependency log row closes only after the installed version is read on the server | The VPS | The log says resolved while the server still runs the old version |
| 28 | A workflow uses only GitHub's own actions or those of a `lukeisham` repository (D-108) | GitHub's Actions setting | A third-party action is refused when the run starts, and a scheduled workflow fails where nobody looks |
| 29 | The default workflow token is read-only, and every workflow declares its own `permissions:` block | GitHub's Actions setting | A wider default gives every workflow write access to the repository |
| 30 | Every Actions secret is read by a workflow. A secret that no workflow reads is deleted, and so is the key that it opens | GitHub's secrets, the VPS | A leaked old key still opens the server |
| 31 | Secret scanning and push protection stay on | GitHub, the public repository | A pushed key is public before anyone sees it |
| 32 | A Dependabot pull request follows row 26 before it merges, and is never merged unread | GitHub, `main` | An update reaches the live site without a test run |
| 33 | Private vulnerability reporting stays on, and `SECURITY.md` points to it | GitHub, reporters | A reporter opens a public issue that describes the hole |
| 34 | Each installed GitHub App with access to this repository is one that the site or its tooling uses | The GitHub account | An unused app keeps read or write access |
| 35 | The exact upload location in `deploy/nginx.conf` sets `client_max_body_size` no smaller than the picture cap the upload route accepts, and `/uploads/` is cached immutable for a year, which is safe only because every stored and replaced picture takes a new file name (Pictures and Uploads and images guides). Why: nginx refusing a picture the route accepts, or a replaced picture keeping its address, both fail silently for a year | `deploy/nginx.conf`, Pictures, browsers, Cloudflare | A near-limit upload is refused live, or visitors keep a replaced picture from cache |
| 36 | `api/scripts/combine-css.js` joins each unbroken run of stylesheet links into one file in `/assets/css/bundle/`, named by its content, on the VPS only. A print link or another tag ends a run. A joined file is never deleted. Why: each link delays the first paint, a run keeps the cascade order, and a cached page still needs its file. `api/tests/guide-deployment.test.js` | `deploy.sh`, every page and template in `frontend/` | A page shows with rules in the wrong order, or a cached page loses its styles |
| 37 | After the purge, `api/scripts/indexnow-ping.js` sends IndexNow every page of the live sitemap whose `<lastmod>` is on or after the day the last successful `deploy.yml` run started. IndexNow checks the key it sends against `frontend/a24d17dfe29b9111d9332981dc0ae8da.txt` at the site root, so the two always match (D-220). Why: an admin publish rewrites the live sitemap between deploys, so a sitemap read just before the deploy would miss those edits. `api/tests/guide-deployment.test.js` | IndexNow, `frontend/a24d17dfe29b9111d9332981dc0ae8da.txt`, `api/scripts/generate-sitemap.js` | Every ping is refused with 403, or a page is never sent because its `<lastmod>` is wrong |
| 38 | `.github/workflows/publish-mcp-listing.yml` publishes `mcp-server/server.json` to the MCP Registry only when started by hand, signs in with `login github-oidc` and no secret, and runs the `mcp-publisher` release pinned by `MCP_PUBLISHER_VERSION` and checked against `MCP_PUBLISHER_SHA256` | The MCP Registry, GitHub Actions | A push publishes a half-edited listing, or a changed download runs with the workflow's registry sign-in |
| 39 | `deploy.sh` runs `api/scripts/apply-migrations.js` before any step that reads the database, and stops when it fails. The runner lists the pending migrations before it changes anything, and waits up to 30 seconds for the app to release the database. The deploy ends with `api/scripts/check-schema.js`, which reports a wrong structure, a migration that is not recorded, damage and broken links between rows. A report prints a warning and never fails the deploy | Database | The site runs new code on an old structure, or a damaged database goes unseen |
| 40 | `deploy.sh` removes the page folder of the retired `/evidence/single/` address, which `deploy/nginx.conf` redirects. Why: `git reset --hard` keeps untracked pages, and a page at a redirected address is never served but is still read by the later steps | `deploy.sh`, `deploy/nginx.conf`, the VPS working copy | Every deploy log warns about stylesheets that an old page names |

Rows 3, 4 (order inside `deploy.sh` and the step order in the workflow), 5, 8 and 12 are enforced by `api/tests/guide-deployment.test.js` (TEST-10). Rows 10 (the `claude/**` promotion, and that both test steps run before `Push main`) and 11 (the skill names both scripts and the folder) are enforced by the same file. Rows 15, 16 and 37 are enforced by the same file. Rows 18 to 22 and 35 pin the `Cache-Control` of each nginx location and the upload body-size limit, and rows 23 to 25, 28, 29, 39 and 40 are enforced by the same file. `api/scripts/check-live-headers.js` reads rows 18 to 22 from the live site after each deploy. `node api/scripts/check-github-settings.js`, run by hand, compares GitHub with rows 17, 30, 31 and 33. No test reads GitHub's settings. The other rows are not enforced.
