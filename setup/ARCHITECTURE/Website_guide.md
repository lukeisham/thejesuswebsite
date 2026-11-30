# Website guide

The site turns historical evidence about Jesus, entered by an admin, into public pages and interactive timelines, arbor diagrams and maps. Two functions make this work: passkey-gated editing with a draft-to-publish step, and read-only access for visitors and AI agents to published content only.

---

## 1. Cross-app behaviour

| # | Must hold | Outside party | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `ORIGIN` in `.env` is `https://thejesuswebsite.org`. nginx sends `www` and `http` requests to that apex with 308 | Visitor's browser and passkey (WebAuthn) | Passkey login fails with "Client data did not match the challenge" |
| 2 | nginx strips `/api` before Express, so routes mount without it | Visitor's browser, `dev-proxy.js` | Every `/api` call misses its route |
| 3 | Public GET routes return published rows only. Unpublished content is served only under `/admin*`, behind `requireAuth` | Visitors and AI agents | Draft evidence appears on public pages and in MCP results |
| 4 | The MCP server reads no database. It calls the public HTTP API at `API_BASE_URL` | AI agents using `/mcp` | MCP results skip the publishing rules |
| 5 | `/mcp` listens only on `127.0.0.1:3100`. nginx is its only public path, behind the `api` rate-limit zone | AI agents, the public internet | The MCP process is reachable without rate limits |
| 6 | nginx rate-limits `/api/`, `/mcp` and `/api/deploy-webhook` with the `api` zone (10 requests a second, burst 20) | Visitors, bots | A flood reaches Node before any limit applies |
| 7 | HTML is cached at the edge for 60 seconds. `/assets/` and `/uploads/` are cached for one year, so a changed file needs a new URL (`npm run version-assets`) | Cloudflare, browsers | Visitors see old CSS, JS or uploaded files after a deploy |
| 8 | A push to `main` runs `deploy.yml`, which resets the VPS to `origin/main` and runs `deploy.sh`. pm2 starts every process from `ecosystem.config.js` | GitHub Actions, VPS | A hand-started process drifts from the config |
| 9 | `NODE_ENV=production` on the VPS. The dev-login route returns 404 in production, even if `ADMIN_DEV_BYPASS=1` | Anyone who reaches the VPS | Admin access skips passkey login |
| 10 | The ESV key stays in `.env`. An `api/routes/` proxy reads it, and the browser calls only the proxy | ESV API, visitors | The key is exposed in page source |

---

## 2. Project Map

```
thejesuswebsite/
├── setup/
│   └── ARCHITECTURE/       # These guides (see INDEX.md)
├── frontend/               # Public website — static HTML, CSS, JS
│   ├── evidence/           # Detail pages, search, arbor, timeline, maps
│   ├── contextual-essays/
│   ├── debate/             # Challenges, responses, historiography, Wikipedia rankings
│   ├── resources/
│   ├── news-and-blog/
│   └── assets/             # CSS (base/components/layout/pages), JS (ES modules), images, data
├── admin/                  # CMS — passkey auth, CRUD, visual editors
│   ├── diagrams/           # Editors for Arbor, Timeline, Maps pins
│   ├── <entity>/           # One CRUD directory per content type
│   ├── tests/
│   └── assets/
├── api/                    # Express + better-sqlite3
│                           #   routes, models, middleware, config, lib, services, scripts, tests
├── database/               # Schema, migrations, seeds, the .db file
├── mcp-server/             # Read-only MCP tools that call the HTTP API
├── Wikipedia algorithm/    # Scoring data and the vector sidecar
├── public/                 # Runtime-served files — uploads/
├── deploy/                 # nginx configs
├── deploy.sh               # VPS deploy steps (deployment.md)
├── ecosystem.config.js     # pm2 process definitions
├── scripts/                # pm2-apply.js, vector store and sidecar sync
├── .github/workflows/      # deploy.yml
└── dev-proxy.js            # Local-only static server and /api proxy
```

### 2.1 How the parts connect

Both frontends fetch **relative** `/api/...` URLs. In production, nginx (`deploy/nginx.conf`) serves the static files and proxies `/api/` to Express. nginx strips the `/api` prefix, so Express mounts its routes without it. `dev-proxy.js` does the same locally.

In the API, routes call models, and models run prepared SQL against one SQLite file, with no ORM. The MCP server does **not** touch the database. Its tools call the same public HTTP API (`API_BASE_URL`), so they obey the API's publishing rules. On the VPS the default `http://localhost:3000` reaches Express directly, with no `/api` prefix. A client that goes through nginx or `dev-proxy.js` must add `/api` itself.

---

## 3. Modules

`ARCHITECTURE/modules.json` is the owner list (MOD-6): it assigns files to modules and names the
guides that govern each one. It moves no code. A module guide holds the detail, and this guide
holds the links between modules (section 4).

**Collections is a future module.** Its route, model and admin folder exist (`api/routes/collections.js`, `api/models/collection.model.js`, `admin/collections/`), but it has no public page and no guide. When it is built, write its guide on the module template in `INDEX.md`, then add it to `modules.json`.

The shared files `frontend/assets/js/cluster-logic/` form the Visual placement module, which Arbor, Timeline and Maps use. Guide test: `api/tests/guide-modules.test.js` fails when a script in `frontend/assets/js/` has no owner.

---

## 4. Cross-module patterns

Publishing (drafts, static pages, first-paint snapshots, partial saves) is in `publishing-pipeline.md`. The patterns below span the visuals, the admin and the server.

- **Public visuals are split in three.** Arbor, timeline and maps each have `*-data.js`, `*-render.js` and `*-interactions.js` in `frontend/assets/js/<visual>/`. A new public visual uses the same split. The admin editors in `admin/assets/js/admin-*/` are split by task instead (canvas, nodes, edges, zoom).
- **Admin editors reuse public code through bridges.** The modules in `frontend/assets/js/cluster-logic/` hold the placement rules for the timeline, arbor and maps (`ARCHITECTURE/timeline.md`, `arbor.md`, `maps.md`). The public pages import them. The admin pages load classic scripts, so each module that an admin script needs is published as a `window.Admin*` global by one bridge file per visual in `admin/assets/js/cluster-logic-bridge/`: `timeline-bridge.js` (timeline), `edge-path-bridge.js` (arbor) and `cluster-map-pins-bridge.js` (maps). Four rules keep the editor and the public page in step, because a break in any of them shows no error, only a different layout in the editor:
  - A bridge imports names and publishes them. It holds no function, no constant and no renamed export. A bridge with logic is a second copy of a rule.
  - In each `admin/diagrams/*.html` page, a bridge `<script>` comes before every script that reads its global, because scripts run in document order.
  - A script reads only the names that its bridge exports. A name that no bridge exports is `undefined`.
  - No file in `cluster-logic/` uses `document` or `window`, because the bridges and the node tests load these modules where there is no page.

  Adapter logic (DOM measuring, data-shape conversion) goes into the canonical module or the admin caller, never into a bridge. A change to a module's exports updates its bridge in the same commit. Guide test: `api/tests/guide-website-guide.test.js`. Behaviour test: `admin/tests/cluster-logic-bridges.test.js`.
- **The frontend and the admin stay separate (D-017).** They keep separate stylesheets and separate API clients. The frontend client returns `{ data, error }` and never throws. The admin client throws, and it sends the user to the login page on a 401. Neither side imports CSS from the other. When the two must look the same, each side writes the same spec in its own tokens.
- **Admin scripts keep three rules in step with code they cannot import.** Admin scripts are classic scripts, so they cannot import ES modules. `AdminEditorUtils.esc` (`admin/assets/js/admin-editor-utils.js`) must give the same output as `frontend/assets/js/utils/escape-html.js`. `AdminEditorUtils.SLUG_PATTERN` must equal the slug pattern in `api/lib/journal-field-validation.js`, or a form accepts a slug that the API refuses. `isHttpUrl` in `admin/assets/js/admin-identifiers.js` mirrors `frontend/assets/js/utils/safe-url.js`, so only http(s) URLs become links. Behaviour tests: `admin/tests/admin-editor-utils.test.js` and `admin/tests/admin-identifiers.test.js`.
- **Third-party keys stay on the server.** A new outside API follows the ESV pattern: an `api/routes/` proxy reads the key from `.env`, and the browser calls only the proxy (SR-5, `ARCHITECTURE/esv-api.md`).
- **Uploads are files, never code.** Admin uploads go through `api/routes/uploads.js` (behind `requireAuth`) into `public/uploads/`, and nginx serves that folder as static files at `/uploads/`.

## 5. Running locally

1. `cd api && npm install`
2. Create `.env` at the repo root with `NODE_ENV=development`. The API refuses to boot without an explicit `NODE_ENV` (`api/config/load-env.js`).
3. Start the API: `cd api && npm run dev` (port 3000, override with `PORT`).
4. Serve a static root with the proxy: `node dev-proxy.js frontend` or `node dev-proxy.js admin` (default root `admin`, default port 4174). It forwards `/api/*` to port 3000 and strips the prefix.
5. First passkey registration needs `SETUP_TOKEN` in `.env` and no enrolled credential (`api/routes/passkey.js`). Agents that test the admin locally use the `ADMIN_DEV_BYPASS` route instead (`api/routes/dev-bypass.js`).
6. Run tests: `cd api && npm test` and `cd mcp-server && npm test` (Node's built-in test runner). Admin and frontend tests sit beside their code (`admin/tests/`, `frontend/**/tests/`). Run them with `node --test <path>`.

Useful scripts: `npm run sitemap` (regenerate sitemap.xml), `npm run pages` (regenerate all static SEO pages).

## 6. Binding documents

| File | What it governs |
|---|---|
| `setup/Vibe_coding_rules.md` | Code rules, cited throughout the codebase by stable ID (`SR-`, `JS-`, `CSS-`, `API-` and more) |
| `setup/STYLE_GUIDE/INDEX.md` | CSS and visual conventions (split by section — see the index) |
| `setup/ARCHITECTURE/INDEX.md` | The guides for each area, and the rules for writing them |
| `database/schema.sql` | The authoritative database schema |

## 7. Layers

A module uses only modules in its own layer or a lower one (MOD-8). The layer of each module is set in `modules.json`.

| Layer | Name | Job |
| :-- | :-- | :-- |
| 4 | Wiring | Assembles the app: `API wiring`, `Database`, `Deploy and server` |
| 3 | Composed features | Reads from several features: `Publishing`, `Content index` |
| 2 | Features | One thing a user can name: `Arbor`, `Timeline`, `Maps`, `Wikipedia list`, `Wikipedia algorithm`, `ESV verses`, `Analytics`, `Evidence records`, `Essay and response records`, `Debate and historiography records`, `News and blog records`, `Resource records`, `MCP server`, `Public search page`, `News and blog pages`, `Essay and response pages`, `Evidence and challenge pages`, `Historiography pages`, `About and resources pages` |
| 1 | Foundations | Used by features and knows nothing above: `Visual placement`, `Server core`, `Configuration`, `Database access`, `Admin shell`, `Admin API client`, `Admin components`, `Admin editor parts`, `Admin ranking`, `Public text helpers`, `Public DOM helpers`, `Public figures`, `Public data access`, `Public routing`, `Site chrome scripts` |
