# The Jesus Website

Archival style webapp organising and presenting historical information about Jesus.

[thejesuswebsite.org](https://thejesuswebsite.org)

[Module map](https://lukeisham.github.io/thejesuswebsite/): the code's modules and files, by layer.

---

## 1. For AI assistants (MCP)

This project includes an MCP (Model Context Protocol) server that exposes records, essays, lists, news and blog posts for AI assistants — to search and copy.

**Hosted endpoint:** `https://thejesuswebsite.org/mcp`

See [mcp-server/README.md](mcp-server/README.md) for setup and usage.

---

## 2. Running locally

1. `cd api && npm install`
2. Create `.env` at the repo root with `NODE_ENV=development`. The API refuses to boot without an explicit `NODE_ENV` (`api/config/load-env.js`).
3. Start the API: `cd api && npm run dev` (port 3000, override with `PORT`).
4. Serve a static root with the proxy: `node dev-proxy.js frontend` or `node dev-proxy.js admin` (default root `admin`, default port 4174). It forwards `/api/*` to port 3000 and strips the prefix.
5. First passkey registration needs `SETUP_TOKEN` in `.env` and no enrolled credential (`api/routes/passkey.js`). Agents that test the admin locally use the dev login instead (`api/routes/dev-bypass.js`).

### 2.1 Tests and scripts

| Command | Does |
| :-- | :-- |
| `cd api && npm test` | API and guide tests |
| `cd mcp-server && npm test` | MCP server tests |
| `node --test <path>` | One admin or frontend test file |
| `cd api && npm run sitemap` | Writes `sitemap.xml` |
| `cd api && npm run pages` | Writes all static record pages |

---

## 3. License

[CC BY-NC 4.0](LICENSE). You can share and adapt this work for non-commercial use, with credit.
