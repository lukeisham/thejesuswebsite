# Wikipedia quality grid

A reader sees ranked Wikipedia articles and why each ranks where it does. AI agents and readers who copy it get the same evidence.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `wikipedia_article_signals` rows: `signal_key`, `contribution`, `cap` | `table` | Deploy and server |
| `scored_at` and imported article rows | `table` | Deploy and server |
| `family`, `text` | `route` | Visitors and AI agents |
| `wikipedia_article_rank_number`, `published_draft` and article edits | `user action` | Admin |
| Pointer, keyboard and copy button | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/wikipedia.js` | `export` | API wiring |
| `GET /wikipedia` | `route` | Public data access |
| `wikipediaModel` | `export` | Publishing |
| `wikipedia_articles` | `table` | Deploy and server, Save records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getWikipediaArticles`, `html`, `raw`, `safeJoin`, `showToast`, `delegate` | `export` | Public data access, Public DOM helpers |
| `safeHref` | `export` | Public text helpers |
| `loadWholeListOnPrint` | `export` | Site chrome scripts |
| `Admin`, `AdminLayout`, `AdminAuth`, `AdminRanking`, `showToast` | `global` | Admin shell, Admin API client, Admin ranking, Admin components |
| `AdminEditorUtils` | `global` | Admin editor parts |
| `db`, `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Configuration, Database access |
| `requireAuth`, `rateLimit`, `ERRORS`, `sendError`, `parseIdParam`, `validatePageParams`, `refuseStateChange` | `export` | Server core |
| `queryFamily`, `VectorSidecarError` | `export` | Wikipedia algorithm |
| `wikipedia_article_signals` | `table` | Deploy and server |

## 4. Cross-module behaviour

Guide tests: `api/tests/guide-wikipedia-quality-grid.test.js` covers these rows, by number. `api/tests/guide-modules.test.js` covers sections 1 to 3. The scoring, and the import that sets ranks and keeps admin titles and drafts, are in `wikipedia-ranking-pipeline.md`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `SIGNAL_DICTIONARY` keeps the row order of the weights table in `Wikipedia algorithm/ALGORITHM_GUIDE_the_what.md`. `wikipedia-signals.test.js` holds its own copy of the order, so only the guide test reads the table | Wikipedia algorithm | Correct numbers show in the wrong cells, and the grid gradient is false |
| 2 | Each `wikipedia-cell` and `wikipedia-score` modifier class that `wikipedia.js` builds exists in `wikipedia-quality-grid.css` | None (inside this module) | A cell or the score panel has no colour |
| 3 | The grid column count in `wikipedia-quality-grid.css` equals `GRID_COLUMNS`, and the up and down steps in `ARROW_STEP` come from `GRID_COLUMNS` | None (inside this module) | Arrow keys move to the wrong cell |
| 4 | `frontend/debate/wikipedia.html` links `animations.css`, which has the only reduced-motion rule (D-021) | Shared style sheets (`frontend/assets/css/base/animations.css`) | The tooltip still moves for readers who turned motion off |
| 5 | The tier and band thresholds in `wikipedia.js` equal the values in `setup/STYLE_GUIDE/content-patterns.md` §9.14 | Style guide | The spec is wrong, and a later edit moves the code back |
| 6 | `SIGNAL_FAMILY_WHITELIST` equals the keys of `FAMILY_STORE_MAP` in `Wikipedia algorithm/vector-sidecar/family_registry.py` | Wikipedia algorithm | A real family is refused, or an unknown one reaches the sidecar and fails |
| 7 | Each code that `api/lib/vector-sidecar-client.js` puts in a `VectorSidecarError` has an entry in `api/lib/error-codes.js` | Wikipedia algorithm, Server core | A sidecar failure of that kind gets no registry error, and only that rare path shows it |
| 8 | `api/routes/publish.js` publishes through `wikipediaModel.update()`, so `published_draft` stays in `WRITABLE_COLUMNS` | Publishing | The publish call succeeds, and the article does not change |
| 9 | Admin rank rows have the classes `draggable-row` and `drag-handle`, and `admin/assets/css/wikipedia.css` styles the `dragging` and `drop-target` classes that `AdminRanking` sets | Admin ranking | Dragging stops, or shows no drop position |
| 10 | The import writes `scored_at` on every row of the export, in one run. The model returns it, and the page reads it from one page of the list for the last-updated line | Wikipedia algorithm | The line stays hidden, or the first page shows an old date |
| 11 | The admin number of a published article equals its public number. Both lists in `api/models/wikipedia.model.js` order by stored rank, then `id`, and the admin page numbers published rows only | None (inside this module) | One article shows two numbers, or moves between pages |
