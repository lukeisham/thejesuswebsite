# Content index

Lists every content record, published or not, so that the admin can find and open any record from one place.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `req` for `GET /content`, with optional `search` and `mode` in `req.query` | `route` | Signed-in admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/content.js` | `export` | API wiring |
| `GET /content` | `route` | Admin shell |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `requireAuth`, `ERRORS`, `sendError`, `fuzzyMatch` | `export` | Server core |
| `IDENTIFIER_KINDS` | `export` | Document records |
| `identifiers` | `table` | Resource records |
| `evidence_identifiers`, `challenge_identifiers`, `response_identifiers`, `context_essay_identifiers`, `blog_post_identifiers`, `historiography_identifiers`, `site_identifiers`, `witness_identifiers`, `apologetic_identifiers`, `world_event_identifiers` | `table` | Database |
| `archaeological_sites` | `table` | Archaeological sites |
| `witnesses`, `apologetics`, `world_events` | `table` | Document records |
| `evidence` | `table` | Evidence records |
| `context_essays` | `table` | Essay records |
| `responses`, `historiography`, `challenges` | `table` | Debate and historiography records |
| `blog_posts` | `table` | News and blog records |
| `resources` | `table` | Resource records |
| `collections` | `table` | Collections |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-content-index.test.js` covers rows 1 to 3 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each `type` in `CONTENT_ENTITIES` has a label in `TYPE_LABELS` and a case in `contentItemUrl` in `admin/assets/js/dashboard.js` | Admin shell | A dashboard row shows a raw type name, or its title links nowhere |
| 2 | Each table, title column, `slug`, `updated_at` and `list_key` that `CONTENT_ENTITIES` names or claims is in `database/schema.sql` | Database, every record module | The whole dashboard list fails to load after a column is renamed |
| 3 | `CONTENT_ENTITIES` leaves out each `resources` row with an `evidence_id`, because `resources_evidence_sync` keeps its title and publish state equal to the evidence record | Resource records, Database | Each such record shows twice, or a row that differs from its record is hidden |
| 4 | `search` matches a whole unique ID as well as a title: a number on a linked `identifiers` row, or the code of a witness, apologetics or world event record | Resource records, Document records | A search by ID finds nothing |
