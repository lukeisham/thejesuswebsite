# Arbor

An admin links evidence items into a network. The editor and the public page draw the same network, so a reader sees how evidence supports evidence.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `evidence` rows: `id`, `title`, `slug`, `primary_verse`, `description`, `published_draft` | `table` | Evidence records |
| `arbor-data` page block | `snapshot` | Publishing (`api/scripts/embed-initial-data.js`) |
| Node moves and link edits | `user action` | Admin |
| Pointer, keyboard and zoom | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/arbor.js` | `export` | API wiring |
| `GET /arbor` | `route` | Public data access |
| `POST /arbor`, `PUT /arbor/:id`, `DELETE /arbor/:id` | `route` | Admin shell |
| `PUT /arbor/nodes/:evidenceId`, `DELETE /arbor/nodes/:evidenceId` | `route` | Admin shell |
| `arbor_edges` | `table` | Publishing, Save records |
| `arbor_nodes` | `table` | Publishing, Save records |
| `.arbor-tooltip`, `.arbor-edges` | `class` | Arbor |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `computeEdgePath`, `AdminArborComputeEdgePath` | `export` | Visual placement |
| `getArbor`, `readEmbeddedData` | `export` | Public data access |
| `delegate`, `batchWrite`, `createElement`, `formatVerse` | `export` | Public DOM helpers, Public text helpers |
| `mountPanZoom` | `export` | Diagram gestures |
| `showToast`, `revalidateInBackground` | `export` | Public DOM helpers, Public data access |
| `Admin`, `AdminAuth`, `showToast`, `UpdateRecord` | `global` | Admin shell, Admin API client, Admin components, Admin editor parts |
| `db`, `pickWritable`, `runUpdate`, `cachedStatement` | `export` | Configuration, Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam` | `export` | Server core |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-arbor.test.js` covers these rows, by number. `api/tests/guide-modules.test.js` covers sections 1 to 3.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Both callers pass `edge.waypoints` to `computeEdgePath()` | Visual placement | One edge takes two routes |
| 2 | `relationship_type` holds the same values in `RELATIONSHIP_TYPES` and `database/schema.sql` | Evidence records | A link type is refused or drawn as default |
| 3 | The `arbor-data` block has the node fields `x`, `y` and `description` and the edge field `waypoints`, as `GET /arbor` does | Publishing | The first view differs from the live view |
| 4 | `--arbor-canvas-min-height` equals `CONTAINER_MIN_HEIGHT` | None | The clipping warning checks a height that the stylesheet does not draw |
| 5 | `--arbor-grid-size` and `--arbor-grid-dot-radius` are equal in the public and admin token files | None | The editor draws a grid that the public page does not |
| 6 | Saved positions assume a card `NODE_HEIGHT` tall, which equals the `.arbor-node` `min-height`. The public page moves rows down by `rowPush()` at draw time and never saves the result | Admin shell | Cards with wrapped titles cover the rows and links under them |
| 7 | `BRANCH_HEADINGS` in `arbor-render.js` and `BRANCH_SUBHEADINGS` in `arbor-subheadings.js` are keyed by the `slug` of the evidence record at the top of a branch | Evidence records | A branch loses its heading or sub-headings |
| 8 | The editor and the public page take the sub-heading columns from `subheadingColumns()`, and saved card positions are laid out against them | Admin shell | A card placed in a column in the editor shows under another name on the public page |
