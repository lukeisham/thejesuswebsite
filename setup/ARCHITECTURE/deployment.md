# Deployment

Committed work reaches visitors and every working copy safely, so the live site and the code never drift apart.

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
| `deploy.sh` skips `npm install` for `api/` and `mcp-server/`, the GeoIP import and the Wikipedia scoring import when their input files are unchanged since that step last succeeded. `FORCE_FULL_DEPLOY=1` runs every step. The sitemap, static pages, date stamps, data embedding and asset stamping always run | They read the production database, and the reset restores their tracked outputs, so a skipped run would publish stale output. A step that fails is never recorded, so it runs again | A skipped import keeps old data on the VPS, and no error appears |
| A cloud session runs `scripts/send-to-main.sh`. It pushes the committed work to a `claude/**` branch and waits until `origin/main` holds the commit, then prints the pull command, because the cloud cannot reach the dev machine. Luke runs `scripts/pull-from-github.sh` there, led by the sync-to-home skill | Only the dev machine can fast-forward its own working copy | The cloud reports success while the dev machine stays behind `origin/main` |

Rows 3, 4 (order inside `deploy.sh` and the step order in the workflow), 5, 8 and 12 are enforced by `api/tests/guide-deployment.test.js` (TEST-10). Rows 10 (the `claude/**` promotion, and that both test steps run before `Push main`) and 11 (the skill names both scripts and the folder) are enforced by the same file. The other rows are not.
