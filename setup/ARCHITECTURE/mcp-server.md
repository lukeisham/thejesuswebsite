# MCP server

Lets AI assistants read published content through named tools, with the same publishing rules that visitors get.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| A tool call with `arguments` | `service` | Outside (AI agents, through nginx or stdio) |
| `API_BASE_URL` (default `http://localhost:3000`), `PORT` | `user action` | Process environment |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `mcp-server/server.js` | `service` | Deploy and server |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `GET /search` | `route` | Search |
| `GET /evidence/:slug` | `route` | Evidence records |
| `GET /essays/:slug` | `route` | Essay records |
| `GET /blog-posts/:slug`, `GET /news-articles/:slug` | `route` | News and blog records |
| `GET /witnesses/:slug`, `GET /apologetics/:slug`, `GET /world-events/:slug` | `route` | Document records |
| `GET /timeline` | `route` | Timeline |
| `GET /maps/:map_key` | `route` | Maps |
| `GET /collections` | `route` | Collections |
| `GET /id-index/lookup` | `route` | Resource records |
| `@modelcontextprotocol/sdk` | `service` | Outside (npm package) |
| `creativecommons.org` | `service` | Outside (the license page that the reuse terms name) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-mcp-server.test.js` covers rows 1, 2, 4 to 7 and 9 to 12 by text scan. Setup steps are in `mcp-server/README.md`. Row 8 is covered by `api/tests/guide-public-text-helpers.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each path that a tool requests is a route in the Uses table | The modules that own the routes | A renamed route makes the tool answer "not found" or fail for every call |
| 2 | `frontend/llms.txt`, `frontend/.well-known/llms.txt`, `frontend/.well-known/mcp/server-card.json` and `mcp-server/README.md` name every registered tool | AI agents | An agent does not find a tool, or calls one that does not exist |
| 3 | A record route answers 404 for an unknown or unpublished slug. The tools turn that status into their not-found result | The record modules, Maps | An agent reads a missing record as a server fault, or gets an error body as content |
| 4 | `apiRequest` stops a request after 5 s. The error has no `status`, so the tools do not read it as a 404 | The modules that own the routes | An agent waits without end on a hung API, or a timeout is read as a missing record |
| 5 | The process listens on `127.0.0.1` only. `location /mcp` in `deploy/nginx.conf` proxies to it and keeps `limit_req`, `limit_conn`, `client_max_body_size` and `access_log` | Deploy and server | A client reaches the process directly and skips the rate limits, the body cap and the log, which exist only in nginx |
| 6 | Files that name the MCP or API address for agents use the bare domain, and the `www` redirects use 308 | Deploy and server, AI agents | A 301 lets a client repeat a POST as a GET, so an agent that follows a `www` link gets a 400 while the site still works |
| 7 | `frontend/llms.txt` and `frontend/.well-known/llms.txt` document the manuscripts endpoint (published manuscripts oldest to newest, paginated) and the identifier payload fields `manuscript_date_display`, `manuscript_date_start_year`, `manuscript_date_end_year` and `manuscript_description`, and the two copies stay in sync. No MCP tool is added for manuscripts | AI agents, Resource records | An agent does not find the manuscripts endpoint, or the two copies disagree |
| 8 | Essay and blog reads serve the body as the parsed version 1 JSON document with its plain-text shadow beside it and no format marker. `frontend/llms.txt` and its well-known copy state the same body shape for agents who read the raw API. The tools stay read-only | Essay records, News and blog records | An agent reads document JSON as plain text, or a removed format field is presented as current |
| 9 | `mcp-server/server.json` names the bare-domain endpoint `https://thejesuswebsite.org/mcp` as its one `streamable-http` remote, carries the `version` of `mcp-server/package.json`, and keeps `name` as `io.github.lukeisham/thejesuswebsite` (D-217) with a `description` of 100 characters or fewer. Its icon is a bare-domain URL of a file in `frontend/` | The MCP Registry, and the directories that copy it | The registry refuses the publish, or a listing sends agents to a dead URL, or a new name starts a second listing beside the old one |
| 10 | `mcp-server/tools/getCollections.js` lists only what the public collection list returns and holds no list of its own. `records_api` is the address of the items of each collection | Collections | Agents miss a collection, or are sent to one that is gone |
| 11 | Each tool is listed with annotations (read-only unless it exports its own) and exports an `outputSchema`, and a successful result sends `structuredContent` that fits it. A tool that takes a slug or key says in its description what a missing one returns | AI agents | A client rejects the result, asks before a safe read, or reads a missing record as a fault |
| 12 | Each successful tool result carries `reuse`. A record keeps the one that the API gave it, and `mcp-server/reuse-terms.js` adds the site's to every other result. Its `REUSE_TERMS` equals the one in `api/middleware/reuse-terms.js`, and both `llms.txt` copies state the same license and explain `reuse` | Server core, AI agents | Agents read different terms from each source, or none |
