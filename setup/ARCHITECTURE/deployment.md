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
| `thejesuswebsite.db`, with its `schema_migrations` and `geoip_blocks` rows | `table` | The production database |
| `package.json` and `package-lock.json` | `snapshot` | `api/` and `mcp-server/` |
| `GeoLite2-Country-Blocks-IPv4.csv` and `GeoLite2-Country-Locations-en.csv` | `snapshot` | `api/data/geoip/`, on the VPS |
| `DEPLOY_WEBHOOK_SECRET`, `ASSET_VERSION` and `HEALTH_TIMEOUT_MS` | `snapshot` | Process environment |
| `DEPLOY_ID`, the id of one deploy run | `snapshot` | `api/routes/deploy-webhook.js` |
| `deploy-status.json`, the result of the restart and health check | `snapshot` | `scripts/pm2-apply.js` |
| Health replies from `http://127.0.0.1:3000/health`, `http://127.0.0.1:3100/health` and `http://127.0.0.1:8901/health` | `service` | The API, MCP server and vector sidecar processes |
| `sitemap.xml`, whose addresses the warm-up requests, and `llms.txt` and `robots.txt`, which the purge names | `snapshot` | The live site |
| `modules.json`, which the module map reads from `main` each time someone opens it | `snapshot` | `setup/ARCHITECTURE/modules.json`, through `https://raw.githubusercontent.com` |
| Replies from `gh`, the repository's settings on GitHub | `service` | GitHub, read by `api/scripts/check-github-settings.js` when a person runs it |
| `API_PORT` and `PROXY_PORT` | `user action` | A person who runs `dev-proxy.js` on the local copy |
| `VPS_HOST`, `VPS_USER` and `VPS_SSH_KEY_PATH` | `user action` | A person who runs `scripts/sync-vector-sidecar.sh`, from the shell or `.env` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `wikipedia_articles`, `wikipedia_article_signals` | `table` | Wikipedia list |
| `api/routes/deploy-webhook.js`, `api/routes/deploy-status.js` | `export` | API wiring |
| `deploy/nginx.conf` | `service` | API wiring |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `api/scripts/import-geoip.js` | `service` | Analytics |
| `db` | `export` | Configuration |
| `ERRORS`, `sendError` | `export` | Server core |
| `gh` | `service` | Outside (GitHub's command line tool and API) |
| `Wikipedia algorithm/vector-sidecar/requirements.txt`, the sidecar's Python packages | `snapshot` | Wikipedia algorithm |
| `ssh` | `service` | Outside (SSH into the VPS, from `scripts/sync-vector-sidecar.sh`) |
| `https://api.cloudflare.com` | `service` | Outside (Cloudflare cache purge) |
| `https://raw.githubusercontent.com` | `service` | Outside (the module list for the module map) |
| `https://github.com` | `service` | Outside (the file links on the module map) |

## 4. Cross-module behaviour

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Work flows to GitHub `main`, then to the VPS and back to the local copy. Nothing is live until it is on `main` and deployed. Why: only the code on the VPS has effect, which matters most for security and auth fixes | GitHub `main`, the VPS, the local copy | A fix stays local and the site stays unsafe |
| 2 | Every fix made directly on the VPS is mirrored into the local tree and pushed. Why: each deploy runs `git reset --hard origin/main` | The VPS working copy, the local tree | The next deploy erases the hot fix |
| 3 | The webhook runs `deploy.sh` with `SKIP_RESTART=1`, replies, then starts `scripts/pm2-apply.js` detached. Why: a pm2 restart inside `deploy.sh` kills the process that serves the webhook | `api/routes/deploy-webhook.js`, `deploy.sh`, `scripts/pm2-apply.js` | The deploy stops halfway and the workflow waits for a status that never comes |
| 4 | The order is: page generation, module preload links, asset stamp, nginx reload (all inside `deploy.sh`), pm2 restart and health check, Cloudflare purge, the live header check, then the warm-up of the cache. Why: the preload runs after the pages so that generated pages get the links, and before the stamp so that the stamp versions each link. The purge runs after the origin serves new content. The header check runs after the purge, or it reads old edge copies. The warm-up only reads, so it runs last | `deploy.sh`, `.github/workflows/deploy.yml`, Cloudflare | A link written after the stamp names an unversioned file, and the browser fetches every module twice. A purge that runs earlier lets the edge cache old bytes again |
| 5 | The workflow never has `continue-on-error`. A failed purge, restart, health check or live header check turns the job red on purpose. The warm-up prints a warning and never fails the job. Why: a red job is the only signal that the edge may hold old HTML | `.github/workflows/deploy.yml` | The edge serves old content and the job looks green |
| 6 | `api/scripts/version-assets.js` runs on the VPS working copy only, never in the committed tree. Why: each reset removes the stamp and the next deploy applies it again | `api/scripts/version-assets.js`, the VPS working copy | A stamp in the committed tree makes local dev and the diff noisy. A missing stamp on the VPS serves old JS and CSS (`performance-and-caching.md`) |
| 7 | `/etc/nginx/sites-available/thejesuswebsite` on the VPS is a symlink to `deploy/nginx.conf`. Why: `deploy.sh` reloads the file at that path and never copies the repo file there | The VPS nginx config, `deploy/nginx.conf` | A committed header change reloads "successfully" and has no effect |
| 8 | Only one deploy runs at a time: the workflow has a `concurrency` group, and the webhook returns 409 while a deploy runs. Why: two deploys would reset and restart over each other | `.github/workflows/deploy.yml`, `api/routes/deploy-webhook.js` | Two resets and restarts overlap, and the site can end in a half-updated state |
| 9 | Files ignored by git (most of `setup/`, `.env`, and the SQLite database files) never reach GitHub or the VPS. `.gitignore` lists the `setup/` files that are tracked. Why: the VPS gets the repository only | `.gitignore`, the VPS | A rule or script that lives in an ignored file does not exist in production |
| 10 | A push to a `claude/**` branch is merged into `main` by `.github/workflows/promote-claude-branch.yml`, after the `api/` tests and every `admin/` and `frontend/` test file pass, and then starts `deploy.yml` with `workflow_dispatch`. Why: a push made with the workflow token never triggers the `push` trigger of `deploy.yml`. The tests run with Python 3.14, which the syntax check needs | `.github/workflows/promote-claude-branch.yml`, `.github/workflows/deploy.yml` | The merge lands on `main` and no deploy runs |
| 11 | `scripts/pull-from-github.sh` only fast-forwards local `main`. A person runs it by hand, led by the sync-to-home skill (`setup/SKILLS/!SyncToHome/SKILL.md`). Why: a merge or a reset would overwrite local commits and edits | `scripts/pull-from-github.sh`, the sync-to-home skill | Local work is lost |
| 12 | The purge lists HTML only, as `files` and `prefixes`. It never uses purge_everything and never lists `/assets/`. Every top-level folder and page file of `frontend/` is in a list, or in the guide test's exception list with a reason. Why: Cloudflare keeps an HTML page for one day (D-070). A JS, CSS or image copy never goes stale, because its URL changes when it does | Cloudflare, `.github/workflows/deploy.yml` | A purge of everything makes the next visitor and the performance check wait for the VPS. A section that is missing from the list keeps its old HTML for up to a day |
| 13 | `deploy.sh` skips `npm install` for `api/` and `mcp-server/`, the GeoIP import and the Wikipedia scoring import when their input files are unchanged since that step last succeeded. `FORCE_FULL_DEPLOY=1` runs every step. The sitemap, static pages, date stamps, data embedding and asset stamping always run. Why: they read the production database, and the reset restores their tracked outputs, so a skipped run would publish stale output. A step that fails is never recorded, so it runs again | `deploy.sh`, the production database | A skipped import keeps old data on the VPS, and no error appears |
| 14 | A cloud session runs `scripts/send-to-main.sh`. It pushes the committed work to a `claude/**` branch and waits until `origin/main` holds the commit, then prints the pull command, because the cloud cannot reach the dev machine. Luke runs `scripts/pull-from-github.sh` there, led by the sync-to-home skill. Why: only the dev machine can fast-forward its own working copy | `scripts/send-to-main.sh`, the dev machine | The cloud reports success while the dev machine stays behind `origin/main` |
| 15 | `.github/workflows/pages.yml` publishes `modules.html`, and no other file, to GitHub Pages. The page reads `modules.json` from `main` when someone opens it, and its layer names match the Layers table of the app guide. Why: the map stays current with no republish, and no other repository file reaches the Pages site (D-102) | GitHub Pages, `setup/ARCHITECTURE/modules.json`, the app guide | The map shows old or wrong layers, or Pages publishes the whole repository |
| 16 | `.github/workflows/check-modules.yml` runs `guide-modules.test.js` and `guide-deployment.test.js` on each push to `main`. Why: a direct push runs no other tests, and the module map reads `modules.json` from `main` | `api/tests/`, `setup/ARCHITECTURE/modules.json` | The module map shows a wrong list and nothing turns red |
| 17 | The ruleset on `main` blocks only deletion and force pushes. It never requires a pull request, a status check or a signed commit. Why: `Push main` in `.github/workflows/promote-claude-branch.yml` uses the workflow token, which cannot meet those rules, and a Dependabot merge goes to `main` too (D-108). The other GitHub settings are in the GitHub settings guide | The Protect main ruleset on GitHub, `.github/workflows/promote-claude-branch.yml` | Every `claude/**` promotion stops at `Push main`, and `scripts/send-to-main.sh` only reports a time-out |

Rows 3, 4 (order inside `deploy.sh` and the step order in the workflow), 5, 8 and 12 are enforced by `api/tests/guide-deployment.test.js` (TEST-10). Rows 10 (the `claude/**` promotion, and that both test steps run before `Push main`) and 11 (the skill names both scripts and the folder) are enforced by the same file. Rows 15 and 16 are enforced by the same file. Row 17 is a GitHub setting, which no test can read. The other rows are not.
