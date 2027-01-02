# Configuration

Loads the one environment file, the content-page list and the one SQLite connection. Every part of the API reads its settings and its database from here, so a setting changes in one place.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `.env` | `snapshot` | Operator, at the repo root |
| `process.env` | `snapshot` | pm2 (`ecosystem.config.js`) and the shell |
| `NODE_ENV`, `ADMIN_DEV_BYPASS`, `ADMIN_DEV_BYPASS_SECRET` and `SETUP_TOKEN`, which the start checks read | `snapshot` | The environment file |
| `thejesuswebsite.db`, the database file when `DB_PATH` is not set | `snapshot` | `database/` |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `db` | `export` | Analytics, Arbor, Collections, Content index, Database access, Debate and historiography records, Deploy and server, Essay records, Evidence records, Maps, News and blog records, Publishing, Resource records, Search, Sign-in, Site settings, Sources, Timeline, Pictures, Wikipedia list, Database, Map labels, Save records, Server core, Document records, Archaeological sites, Footnote notes, Diagram pictures, Timeline-data records |
| `CONTENT_PAGES` | `export` | Publishing, Resource records |
| `loadEnv`, `validateProdEnv` | `export` | API wiring, News and blog records, Agent tool |

## 3. Uses

None.

## 4. Cross-module behaviour

Guide test: `api/tests/guide-configuration.test.js` covers rows 1 to 4 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `loadEnv` runs before the first `require` that reads `process.env`. `api/server.js` calls it on its first code line | API wiring | `DB_PATH` and `RP_ID` keep their defaults, with no error |
| 2 | `validateProdEnv` stops a production start when `RP_ID` or `ORIGIN` is missing | API wiring | The origin and RP ID checks weaken with no error |
| 3 | `db` turns foreign keys on for its connection | Every model | Deleting a parent row leaves its child rows behind, with no error |
| 4 | Pictures reads the one `db` connection like every other model, and `CONTENT_PAGES` stays owned here while Publishing reads its `imageColumn` values for the sharing image of each thumbnail-bearing type | Pictures, Publishing | A second connection sees different data, or the sharing-image columns are defined in two places |
