# Publishing

Turns a saved record into public pages, so that visitors and search engines read an approved record at its own address.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `type`, `id` in `req.params` | `route` | Signed-in admin |
| Published rows of each content table | `table` | Evidence records, Essay records, Debate and historiography records, News and blog records, Collections |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/publish.js` | `export` | API wiring |
| `POST /publish/:type/:id`, `DELETE /publish/:type/:id` | `route` | Admin shell |
| `api/scripts/generate-sitemap.js`, `api/scripts/regenerate-pages.js`, `api/scripts/embed-initial-data.js` | `service` | Deploy and server |
| `evidence-list-data` | `snapshot` | Evidence and challenge pages |
| `arbor-data` | `snapshot` | Arbor |
| `timeline-data` | `snapshot` | Timeline |
| `map-data` | `snapshot` | Maps |
| `frontend/sitemap.xml` | `snapshot` | Deploy and server |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db`, `CONTENT_PAGES` | `export` | Configuration |
| `requireAuth`, `ERRORS`, `sendError`, `parseIdParam`, `safeReadFile`, `safeWriteFile`, `safeMkdir`, `escapeHTML` | `export` | Server core |
| `evidenceModel` | `export` | Evidence records |
| `essayModel` | `export` | Essay records |
| `responseModel`, `historiographyModel`, `popularChallengesModel`, `academicChallengesModel` | `export` | Debate and historiography records |
| `blogPostModel`, `newsArticleModel` | `export` | News and blog records |
| `wikipediaModel` | `export` | Wikipedia list |
| `collectionModel` | `export` | Collections |
| `evidence` | `table` | Evidence records |
| `context_essays` | `table` | Essay records |
| `responses`, `historiography`, `challenges` | `table` | Debate and historiography records |
| `blog_posts`, `news_articles` | `table` | News and blog records |
| `collections` | `table` | Collections |
| `arbor_nodes`, `arbor_edges` | `table` | Arbor |
| `maps`, `map_pins` | `table` | Maps |
| `site_settings` | `table` | Site settings |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-publishing.test.js` covers rows 1 to 5 and 7 to 9 by text scan. `api/tests/page-generator.test.js` covers the preload that row 8 writes. The steps to add a content type are at the top of `api/config/content-pages.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Publishing writes the static page of the row, and unpublishing removes it. A failed page step does not undo the publish. `api/routes/publish.js` writes the failure to the log | Every record module | A published row has no page, or an old one, until `api/scripts/regenerate-pages.js` runs again |
| 2 | The head of each generated page preloads the API read of its row: a `preload` link with `crossorigin` for the address `/api/`, the type and the slug. `renderSeoBlock()` builds the address from `config.type`, and `frontend/assets/js/api.js` fetches the same address for that type (D-073) | Public data access | A different address, or a preload without `crossorigin`, makes the browser fetch the row twice. No page breaks |
| 3 | Each key of `CONTENT_PAGES` has a `[slug].html` template that holds the SEO placeholder comment, and `MODELS` in `api/routes/publish.js` has the same key. There is no script router: each slug gets one real file | Configuration, every record module | A type has no page and no SEO head, or it cannot be published |
| 4 | The address prefixes in `api/scripts/generate-sitemap.js` are the `urlPattern` values of `CONTENT_PAGES` | Configuration | The sitemap sends search engines to addresses that no page serves |
| 5 | The `og:image` and `twitter:image` of a generated page are the record's picture as a full URL, or the site settings `og_image` when the record has no picture. `renderSeoBlock()` makes a `/` path absolute on the site base, and the evidence `imageColumn` is `image` | Site settings, Evidence records, News and blog records | A relative address gives social previews no picture, or the site default shows for a record that has one |
| 6 | List and visual pages carry an embedded snapshot, and `frontend/assets/js/utils/data-revalidation.js` draws again only if the live data differs | Public data access, Arbor, Maps, Timeline, Evidence and challenge pages | A renderer that skips the snapshot makes the page flash or jump |
| 7 | A blog post is registered in `MODELS` in `api/routes/publish.js`, in `CONTENT_PAGES`, in `api/scripts/generate-sitemap.js`, in `api/models/search.model.js` and in its `blog_posts_fts` triggers | News and blog records, Search, Database | A post publishes with no page, no sitemap entry or no search result |
| 8 | A generated evidence page with a picture preloads it. `renderImagePreload()` repeats the `srcset` and `sizes` of the primary picture in `frontend/assets/js/evidence-detail.js`, or its `src` when there is no display copy. `preloadImageColumn` turns it on | Evidence and challenge pages | The picture paints late, or the browser downloads an extra file |
| 9 | `POST` and `PUT` of a record write no page, so the record editors of essay, blog, response, historiography, challenge and evidence call `Admin.syncPublicPage` after they create a published record or save one. A failed page step is not reported as a failed save | Admin shell, Admin editor parts, the record modules | A published record has no page, or an old one, until the next deploy. A retry of a create makes a second record |
