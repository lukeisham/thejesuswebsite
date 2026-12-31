# Website guide

The site presents historical evidence about Jesus, so that visitors and AI agents can read and examine it, and only reviewed work reaches them.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| Page, API and upload requests to `thejesuswebsite.org` | `service` | Visitors and search engines, through Cloudflare and nginx |
| `CF-Connecting-IP` request header | `service` | Cloudflare |
| Passkey sign-in, record edits and image uploads | `user action` | The admin |
| Tool calls at `/mcp` | `service` | AI agents |
| A `push` to `main` or a `claude/**` branch | `service` | GitHub, which runs the workflows |
| `X-Deploy-Token` request header | `service` | GitHub Actions |
| `ORIGIN`, `RP_ID`, `NODE_ENV`, `SETUP_TOKEN`, `ESV_API_KEY`, `DEPLOY_WEBHOOK_SECRET` | `user action` | A person who writes `.env` on the server |
| `GeoLite2-Country-Blocks-IPv4.csv`, `GeoLite2-Country-Locations-en.csv` | `snapshot` | MaxMind, placed on the server by hand |
| Passage text | `service` | ESV API |
| Saved copy addresses of news pages | `service` | Internet Archive |
| Article text, paragraph labels and model files | `service` | Wikipedia, Jev, DeepSeek and Hugging Face, to offline scoring |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `frontend/index.html` | `service` | Visitors and search engines (home address) |
| `api/config/content-pages.js` | `service` | Visitors and search engines (the address of each record page) |
| `frontend/sitemap.xml`, `frontend/robots.txt` | `service` | Search engines and crawlers |
| `frontend/llms.txt`, `frontend/.well-known/llms.txt`, `frontend/.well-known/api-catalog`, `frontend/.well-known/mcp/server-card.json` | `service` | AI agents |
| `mcp-server/server.js` | `service` | AI agents (`/mcp`) |
| `GET /evidence`, `GET /evidence/:slug`, `GET /essays`, `GET /essays/:slug` | `route` | AI agents |
| `GET /responses`, `GET /responses/:slug`, `GET /popular-challenges`, `GET /popular-challenges/:slug` | `route` | AI agents |
| `GET /academic-challenges`, `GET /academic-challenges/:slug`, `GET /historiography`, `GET /historiography/:slug` | `route` | AI agents |
| `GET /blog-posts`, `GET /blog-posts/:slug`, `GET /news-articles`, `GET /news-articles/:slug` | `route` | AI agents |
| `GET /search`, `GET /timeline`, `GET /maps`, `GET /maps/:map_key`, `GET /arbor` | `route` | AI agents |
| `GET /resources`, `GET /map-labels`, `GET /identifiers`, `GET /manuscripts`, `GET /wikipedia`, `GET /collections`, `GET /sources`, `GET /id-index`, `GET /id-index/lookup` | `route` | AI agents |
| `GET /witnesses`, `GET /witnesses/:slug` | `route` | AI agents |
| `GET /redirects/id/evidence/:id` | `route` | Readers, scholars and AI agents, at the public address `/id/evidence/<number>` |
| `GET /apologetics`, `GET /apologetics/:slug`, `GET /world-events`, `GET /world-events/:slug` | `route` | AI agents |
| `frontend/.well-known/apple-app-site-association` | `service` | Apple devices (passkey fill) |
| `admin/index.html` | `service` | The admin (`/admin/`) |
| `POST /deploy-webhook`, `GET /deploy-status` | `route` | GitHub Actions |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `https://api.esv.org/v3/passage/text/` | `service` | Outside (ESV API), called by ESV verses |
| `https://web.archive.org/cdx/search/cdx`, `https://web.archive.org/save/` | `service` | Outside (Internet Archive), called by News and blog records |
| `https://api.cloudflare.com/client/v4/zones/` | `service` | Outside (Cloudflare), called by Deploy and server |
| `https://api.indexnow.org/indexnow` | `service` | Outside (IndexNow, which passes changed pages to Bing, Yandex and others), called by Deploy and server |
| `npm install` | `service` | Outside (npm registry), called by Deploy and server |
| `https://github.com/modelcontextprotocol/registry/releases/download/` | `service` | Outside (GitHub, which hosts the MCP Registry publisher), called by Deploy and server |
| `https://en.wikipedia.org/w/api.php` | `service` | Outside (Wikipedia), called by Wikipedia algorithm |
| `https://api.typesafe.ai/v1/systemone` | `service` | Outside (Jev), called by Wikipedia algorithm |
| `https://api.deepseek.com` | `service` | Outside (DeepSeek), called by Wikipedia algorithm |
| `https://huggingface.co/` | `service` | Outside (Hugging Face), called by Wikipedia algorithm |
| `https://www.youtube-nocookie.com` | `service` | Outside (YouTube), called by Video embed |

## 4. Cross-app behaviour

Guide test: `api/tests/guide-website-guide.test.js` covers rows 2, 5, 9, 10 and 11, the shape of this table, and sections 2, 3, 5 and 6, by text scan. `api/tests/guide-modules.test.js` covers the section order and the intent.

| # | Must hold | Outside party | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `ORIGIN` in `.env` is `https://thejesuswebsite.org`. nginx sends `www` and `http` requests to that apex with 308 | Visitor's browser and passkey (WebAuthn) | Passkey login fails with "Client data did not match the challenge" |
| 2 | nginx strips `/api` before Express, so routes mount without it | Visitor's browser, `dev-proxy.js` | Every `/api` call misses its route |
| 3 | Public GET routes return published rows only. Unpublished content is served only under `/admin*`, behind `requireAuth` | Visitors and AI agents | Draft evidence appears on public pages and in MCP results |
| 4 | The MCP server reads no database. It calls the public HTTP API at `API_BASE_URL` | AI agents using `/mcp` | MCP results skip the publishing rules |
| 5 | `/mcp` listens only on `127.0.0.1:3100`. nginx is its only public path, behind the `api` rate-limit zone | AI agents, the public internet | The MCP process is reachable without rate limits |
| 6 | nginx rate-limits `/api/`, `/mcp` and `/api/deploy-webhook` with the `api` zone (10 requests a second, burst 20) | Visitors, bots | A flood reaches Node before any limit applies |
| 7 | Browsers keep HTML for 60 seconds. The edge keeps it for one day, and each deploy purges it. `/assets/` and `/uploads/` are cached for one year, so a changed file needs a new URL (Deployment guide, rows 18 to 22) | Cloudflare, browsers | Visitors see old CSS, JS or uploaded files after a deploy |
| 8 | A push to `main` runs `deploy.yml`, which resets the VPS to `origin/main` and runs `deploy.sh`. pm2 starts every process from `ecosystem.config.js` | GitHub Actions, VPS | A hand-started process drifts from the config |
| 9 | `NODE_ENV=production` on the VPS. The dev-login route returns 404 in production, even if `ADMIN_DEV_BYPASS=1` | Anyone who reaches the VPS | Admin access skips passkey login |
| 10 | `GET /manuscripts` is a public read contract: published manuscripts only, oldest to newest with undated last, paginated like the other lists. The manuscripts list is derived from manuscript identifiers, not a manual `resources` list, and each entry is anchored on the Manuscripts page | Visitors and AI agents | An agent reads a hand-ranked list, or a mention anchor has no entry |
| 11 | `frontend/robots.txt` sends `Content-Signal: ai-train=yes, search=yes, ai-input=yes`, so AI search and answer tools may read and cite pages, and models may train on them (D-231). Both `llms.txt` copies state the same signal. It sends no `Crawl-delay` (D-216) | Search engines, AI crawlers and answer tools | AI answer tools leave the site out of their answers, or models leave it out of their training, or Bing indexes the site slowly |
| 12 | A printed evidence PURL, `https://thejesuswebsite.org/id/evidence/<number>`, is a promise: the domain stays registered and the address form never changes | Readers, scholars and printed works | Every citation of a record stops working |

## 5. Layers

A module uses only modules in its own layer or a lower one (MOD-8). `modules.json` sets the layer of each module. A link is an import, a global, a script tag or a shell call. A route or table name in a Uses table is not a link, for layers or for cycles.

| Layer | Name | Job |
| :-- | :-- | :-- |
| 4 | Wiring | Assembles the app: `API wiring`, `Database`, `Deploy and server`, `Performance and caching` |
| 3 | Composed features | Reads from several features: `Publishing`, `Content index`, `Search`, `MCP server`, `Footnote notes` |
| 2 | Features | One thing a user can name: `Arbor`, `Timeline`, `Maps`, `Wikipedia list`, `Wikipedia algorithm`, `Analytics`, `Evidence records`, `Essay records`, `Debate and historiography records`, `News and blog records`, `Resource records`, `Public search page`, `News and blog pages`, `Essay and response pages`, `Evidence and challenge pages`, `Historiography pages`, `About and resources pages`, `Sources`, `Uploads and images`, `Pictures`, `Site settings`, `Sign-in`, `Save records`, `Collections`, `Map labels`, `Archaeological sites`, `Document records`, `Agent tool`, `MMDD`, `MMDD viewer`, `Diagram pictures` |
| 1 | Foundations | Used by features and knows nothing above: `AI highlight`, `Visual placement`, `Diagram gestures`, `Server core`, `Configuration`, `Database access`, `Admin shell`, `Admin API client`, `Admin components`, `Admin editor parts`, `Admin ranking`, `Public text helpers`, `Public DOM helpers`, `Public figures`, `Video embed`, `Public data access`, `Public routing`, `Site chrome scripts`, `Public design tokens`, `Public components`, `Public page shell`, `ESV verses`, `MMDD scene`, `Event globe` |

## 6. App laws

Guide test: `api/tests/guide-website-guide.test.js` covers laws 1 to 12 by text scan.

| # | Must hold | Applies to | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | The public site and the admin share no stylesheet and no API client. The admin loads public script only through the visual bridges and the toast module. A look that both need is written twice, each in its own tokens (D-017, D-094) | Every public and admin module | A change for one side breaks the other, and no error appears |
| 2 | Each public visual keeps its data, render and interactions scripts separate | Arbor, Timeline, Maps, MMDD viewer | A change to loading or drawing breaks the controls of the visual |
| 3 | A browser page loads and calls only the address of the site. The two exceptions are the YouTube player, which loads after the visitor presses play, and the ESV link guard's reachability probe to `https://www.esv.org`. An outside API that needs a key is reached through a route in `api/routes/` that reads the key from `.env` | Every public and admin module, and each module that calls a keyed outside API | The key shows in page source, or the page policy blocks the call in production only |
| 4 | Each public page has one `<h1>`, in the visually hidden header, and its visible headings start at `<h2>` | Every public page module | Screen readers meet two page titles or a skipped heading level |
| 5 | The `:focus-visible` outline in `reset.css` stays visible. CSS that removes it supplies a replacement | Every public stylesheet | A keyboard user cannot see which control has the focus |
| 6 | Each public page has `<a class="skip-link" href="#main-content">`, which `invisible-header.css` styles | Every public page module | A keyboard user cannot skip the navigation |
| 7 | Every pointer action on a visual has a keyboard action, with a `*-keyboard.test.js` case. The target is WCAG | Arbor, Timeline, Maps, MMDD scene | A control works only with a mouse |
| 8 | An executable inline script exists only in a page on `INLINE_SCRIPT_PAGES` in `api/tests/guide-website-guide.test.js`, and the list only shrinks. The page policy allows inline scripts, so the browser does not block a new one (D-066) | Every public and admin page module | A new or injected inline script runs with no block |
| 9 | ES modules load at the bottom of `<body>` or with `defer`, and images use `loading="lazy"` or `data-src`. Only the home hero, the footer mark and the primary evidence picture (`fetchpriority="high"`) load eagerly. A `data-src` image needs `main.js` on the page | Every public page module | A page loads slower and no test fails |
| 10 | Every content `<img>` carries `width` and `height`. The map background is the one exception | Every public page module | The page shifts when an image loads, which shows only on a slow connection |
| 11 | A list row with no thumbnail renders a placeholder `<div>`, never an `<img>` with an empty `src`, and a row thumbnail has `alt=""` | News and blog pages, Essay and response pages, Evidence and challenge pages, Historiography pages, Public search page | A broken-image glyph shows, or a screen reader reads each row title twice |
| 12 | Each hand-written page in `frontend/` (a git-ignored generated page is not scanned) has one `<link rel="canonical">` to `https://thejesuswebsite.org` and its path, with a folder address for an `index.html`. `404.html` and the `[name].html` templates have none, because `api/services/page-generator.js` writes the link into each generated page | Every public page module | Search engines split one page's ranking across its `.html`, folder and query-string addresses |
