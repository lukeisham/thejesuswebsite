# Deployment

Committed work reaches visitors and every working copy safely, so the live site and the code never drift apart.

**Source of truth:** `.github/workflows/deploy.yml` and `deploy.sh` — win any disagreement with this doc.
**Spans:** `.github/workflows/deploy.yml`, `.github/workflows/promote-claude-branch.yml`, `scripts/send-to-main.sh`, `scripts/pull-from-github.sh`, `setup/SKILLS/!SyncToHome/SKILL.md`, `api/routes/deploy-webhook.js`, `api/routes/deploy-status.js`, `deploy.sh`, `scripts/pm2-apply.js`, `ecosystem.config.js`, `deploy/nginx.conf`, `api/scripts/version-assets.js`, `api/scripts/preload-modules.js`, `api/scripts/check-live-headers.js`, `api/scripts/deploy-step-cache.js`.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `push` to `main` | `service` | GitHub, which runs `.github/workflows/deploy.yml` |
| `workflow_dispatch` | `service` | GitHub, started by `.github/workflows/promote-claude-branch.yml` |
| `SKIP_RESTART` | `service` | `api/routes/deploy-webhook.js`, which sets it before it runs `deploy.sh` |
| `FORCE_FULL_DEPLOY` | `user action` | A person at the VPS shell, as an environment variable |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `scripts/pm2-apply.js` | `service` | Wikipedia algorithm |
| `wikipedia_articles`, `wikipedia_article_signals` | `table` | Wikipedia list |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `api/scripts/import-geoip.js` | `service` | Analytics |
| `db` | `export` | Server core |

## 4. Cross-module behaviour

| Must hold | Why | Breaks silently if violated |
|---|---|---|
| Work flows to GitHub `main`, then to the VPS and back to the local copy. Nothing is live until it is on `main` and deployed | Only the code on the VPS has effect, which matters most for security and auth fixes | A fix stays local and the site stays unsafe |
| Every fix made directly on the VPS is mirrored into the local tree and pushed | Each deploy runs git reset --hard origin/main | The next deploy erases the hot fix |
| The webhook runs `deploy.sh` with `SKIP_RESTART=1`, replies, then starts `scripts/pm2-apply.js` detached | A pm2 restart inside `deploy.sh` kills the process that serves the webhook | The deploy stops halfway and the workflow waits for a status that never comes |
| The order is: page generation, module preload links, asset stamp, nginx reload (all inside `deploy.sh`), pm2 restart and health check, Cloudflare purge, the live header check, then the warm-up of the cache | The preload step runs after the pages so that generated pages get the links, and before the stamp so that the stamp versions each link. The purge must run after the origin serves new content. The header check must run after the purge, or it reads old edge copies. The warm-up only reads, so it runs last | A link written after the stamp names an unversioned file, and the browser fetches every module twice. A purge that runs earlier lets the edge cache old bytes again |
| The workflow never has `continue-on-error`. A failed purge, restart, health check or live header check turns the job red on purpose. The warm-up prints a warning and never fails the job | A red job is the only signal that the edge may hold old HTML | The edge serves old content and the job looks green |
| `api/scripts/version-assets.js` runs on the VPS working copy only, never in the committed tree | Each reset removes the stamp and the next deploy applies it again | A stamp in the committed tree makes local dev and the diff noisy. A missing stamp on the VPS serves old JS and CSS (`performance-and-caching.md`) |
| `/etc/nginx/sites-available/thejesuswebsite` on the VPS is a symlink to `deploy/nginx.conf` | `deploy.sh` reloads the file at that path and never copies the repo file there | A committed header change reloads "successfully" and has no effect |
| Only one deploy runs at a time: the workflow has a `concurrency` group, and the webhook returns 409 while a deploy runs | Two deploys would reset and restart over each other | Two resets and restarts overlap, and the site can end in a half-updated state |
| Files ignored by git (most of `setup/`, `.env`, and the SQLite database files) never reach GitHub or the VPS. `.gitignore` lists the `setup/` files that are tracked | The VPS gets the repository only | A rule or script that lives in an ignored file does not exist in production |
| A push to a `claude/**` branch is merged into `main` by `.github/workflows/promote-claude-branch.yml`, after the `api/` tests and every `admin/` and `frontend/` test file pass, and then starts `deploy.yml` with `workflow_dispatch` | A push made with the workflow token never triggers the `push` trigger of `deploy.yml` | The merge lands on `main` and no deploy runs |
| `scripts/pull-from-github.sh` only fast-forwards local `main`. A person runs it by hand, led by the sync-to-home skill (`setup/SKILLS/!SyncToHome/SKILL.md`) | A merge or a reset would overwrite local commits and edits | Local work is lost |
| The purge lists HTML only, as `files` and `prefixes`. It never uses purge_everything and never lists `/assets/`. Every top-level folder and page file of `frontend/` is in a list, or in the guide test's exception list with a reason | Cloudflare keeps an HTML page for one day (D-070). A JS, CSS or image copy never goes stale, because its URL changes when it does | A purge of everything makes the next visitor and the performance check wait for the VPS. A section that is missing from the list keeps its old HTML for up to a day |

Rows 3, 4 (order inside `deploy.sh` and the step order in the workflow), 5, 8 and 12 are enforced by `api/tests/guide-deployment.test.js` (TEST-10). Rows 10 (the `claude/**` promotion, and that both test steps run before `Push main`) and 11 (the skill names both scripts and the folder) are enforced by the same file. The other rows are not.

## 5. Shape

0. A cloud session runs `scripts/send-to-main.sh`. It pushes the committed work to a `claude/**` branch, then waits until `origin/main` contains the commit. The cloud cannot reach the dev machine, so it ends by printing the pull command. `.github/workflows/promote-claude-branch.yml` merges the branch into `main`, runs the `api/` tests and then every `*.test.js` file under `admin/` and `frontend/` on the merged result, pushes `main`, and starts `deploy.yml`. A merge conflict or a failed test fails the job and leaves `main` unchanged.
1. A push to `main` triggers `.github/workflows/deploy.yml`.
2. The workflow calls the HTTPS deploy webhook in `api/routes/deploy-webhook.js`. The webhook runs the reset, then `deploy.sh`.
3. `deploy.sh` runs migrations, `npm run pages`, `npm run sitemap`, the about-page date stamps, data embedding, the module preload links, the asset stamp and the nginx reload.
4. `scripts/pm2-apply.js` restarts the pm2 processes and runs the health check.
5. The workflow polls `/api/deploy-status` until the restart and health checks pass. It then purges the Cloudflare copies of the HTML pages. Next, `api/scripts/check-live-headers.js` reads the cache headers of the live public site and fails the job if one breaks the policy in `performance-and-caching.md`. Last, the workflow fetches every page of the sitemap once, so the first visitor to a page does not wait for the VPS.
6. When Luke asks the cloud session to sync to the home computer, it runs `scripts/send-to-main.sh` and shows the `sync-to-home` skill steps. Luke opens Terminal on the dev machine, goes to the project folder, and runs `scripts/pull-from-github.sh`, which fast-forwards local `main` to `origin/main`. The skill ends with a check that local `HEAD` equals `origin/main`. Text for gitignored files cannot travel by git, so the skill also bundles it as one paste-ready Terminal block that only appends or creates, never overwrites. New issue-log rows are numbered on the dev machine, because the log is gitignored and the cloud session cannot see the highest number.

`deploy.sh` skips its slow steps (`npm install` for `api/` and `mcp-server/`, the GeoIP import, the Wikipedia scoring import) when their input files are unchanged since the step last succeeded. `FORCE_FULL_DEPLOY=1` runs every step. The sitemap, static pages, date stamps, data embedding and asset stamping always run, because they read the production database and the reset restores their tracked outputs.

## 6. Extending it

- **A new deploy step:** add it to `deploy.sh` before the nginx reload if it changes served files. Keep the purge before the warm-up, and the warm-up last.
- **A new pm2 process:** define it in `ecosystem.config.js`, and add its health route to `HEALTH_URLS` in `scripts/pm2-apply.js`.
- **A slow step that can be skipped:** wrap it in `deploy-step-cache.js check` and `record` calls in `deploy.sh`. A step that fails is never recorded, so it runs again.

## 7. Not documented here

The migration list is in `database/migrations/`. The nginx rules are in `deploy/nginx.conf`, and the pm2 paths are in `ecosystem.config.js`.
