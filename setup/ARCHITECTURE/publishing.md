# Publishing

Turns saved records and page text into public pages, so that visitors and search engines read approved writing at its own address.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| `type`, `id` in `req.params` | `route` | Signed-in admin |
| `page_content`, `ai_uses`, `ai_parts` of the Home or About page | `route` | Signed-in admin |
| `url`, `title`, `description` of a contents-page card | `route` | Signed-in admin |
| A press on a card and its new wording | `user action` | Admin on the Cards page |
| Each `POST`, `PUT` and `DELETE` of a record with a page | `route` | Express, through `api/server.js` |
| `NODE_ENV`, `CLOUDFLARE_ZONE_ID`, `CLOUDFLARE_PURGE_TOKEN` | `snapshot` | Process environment |
| A page address that has no file | `route` | `deploy/nginx.conf` |
| The dates in `about-dates.json`, which a save of the About page moves forward | `snapshot` | Public page shell |
| Published rows of each content table | `table` | Evidence records, Essay records, Debate and historiography records, News and blog records, Collections, Document records |
| Last commit date of each section page's file, from `git` | `snapshot` | The history of the deployed checkout |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/publish.js`, `api/services/page-sync.js`, `writeMissingPages` | `export` | API wiring |
| `regenerateRecordPages`, `FAILED_HEADER` | `export` | Footnote notes |
| `POST /publish/:type/:id`, `DELETE /publish/:type/:id` | `route` | Admin shell |
| `api/scripts/generate-sitemap.js`, `api/scripts/regenerate-pages.js`, `api/scripts/embed-initial-data.js` | `service` | Deploy and server |
| `evidence-list-data` | `snapshot` | Evidence and challenge pages |
| `arbor-data` | `snapshot` | Arbor |
| `timeline-data` | `snapshot` | Timeline |
| `map-data` | `snapshot` | Maps |
| `frontend/sitemap.xml` | `snapshot` | Deploy and server |
| `api/routes/site-pages.js` | `export` | API wiring |
| `site_pages` | `table` | Database |
| `api/routes/page-cards.js` | `export` | API wiring |
| `page_cards` | `table` | Database |
| `api/routes/redirects.js` | `export` | API wiring |
| `GET /redirects/id/evidence/:id`, `GET /redirects/id/timeline-data/:id` | `route` | Deploy and server |
| `slug_redirects` | `table` | Database |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db`, `CONTENT_PAGES` | `export` | Configuration |
| `cachedStatement` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `sendRichTextError`, `parseIdParam`, `safeReadFile`, `safeWriteFile`, `safeMkdir`, `escapeHTML` | `export` | Server core |
| `existingAvifPath` | `export` | Uploads and images |
| `normalizePassageReference` | `export` | ESV verses |
| `evidenceModel` | `export` | Evidence records |
| `evidencePurl`, `PURL_PATH` | `export` | Evidence records |
| `getTimelineNodes` | `export` | Timeline |
| `essayModel`, `plainText`, `serialiseDocument`, `validateBodyField` | `export` | Essay records |
| `isAiUses`, `isAiParts`, `mountAiUses`, `mountAiHighlight` | `export` | AI highlight |
| `renderRichText`, `renderRichTextFigure` | `export` | Public text helpers |
| `AdminEditorUtils`, `AdminFormBuilder`, `AdminShortcodeHelp` | `global` | Admin editor parts |
| `AdminInsertImage`, `AdminPictureLibrary` | `global` | Pictures |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `responseModel`, `historiographyModel`, `popularChallengesModel`, `academicChallengesModel` | `export` | Debate and historiography records |
| `blogPostModel`, `newsArticleModel` | `export` | News and blog records |
| `wikipediaModel` | `export` | Wikipedia list |
| `collectionModel` | `export` | Collections |
| `siteModel` | `export` | Archaeological sites |
| `witnessModel`, `apologeticModel`, `worldEventModel` | `export` | Document records |
| `timelineDataModel` | `export` | Timeline-data records |
| `identifiersModel`, `resourceModel` | `export` | Resource records |
| `evidence` | `table` | Evidence records |
| `context_essays` | `table` | Essay records |
| `responses`, `historiography`, `challenges` | `table` | Debate and historiography records |
| `blog_posts`, `news_articles` | `table` | News and blog records |
| `collections` | `table` | Collections |
| `buildSlideDeck` | `export` | Collections |
| `GET /collections/admin`, `PUT /collections/:id` | `route` | Collections |
| `GET /essays/admin`, `PUT /essays/:id` | `route` | Essay records |
| `GET /responses/admin`, `PUT /responses/:id`, `GET /historiography/admin`, `PUT /historiography/:id` | `route` | Debate and historiography records |
| `archaeological_sites` | `table` | Archaeological sites |
| `witnesses`, `apologetics`, `world_events` | `table` | Document records |
| `timeline_data` | `table` | Timeline-data records |
| `getNodesAndEdges` | `export` | Arbor |
| `getMapByKey` | `export` | Maps |
| `site_settings` | `table` | Site settings |
| `https://api.cloudflare.com` | `service` | Outside (the cache purge) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-publishing.test.js` covers rows 1 to 5, 7 to 12, 14 to 17 and 19 by text scan, and `api/tests/generate-sitemap.test.js` the dates that row 15 sets. Row 13 is covered by `api/tests/guide-admin-editor-parts.test.js`. `api/tests/page-generator.test.js` covers the preload that row 8 writes and the text that row 14 writes and the structured data of rows 16 and 17, and `api/tests/page-sync.test.js` the behaviour of rows 1 and 9. `api/tests/page-generator.test.js` also covers row 18. `api/tests/guide-publishing.test.js` and `api/tests/redirects-route.test.js` cover rows 22 and 23. The steps to add a content type are at the top of `api/config/content-pages.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `api/services/page-sync.js`, mounted in `api/server.js` before the content routes, makes every static page write. It generates the page of a published record, and removes the page of a record that is deleted, unpublished or given a new slug. A deleted challenge also removes the pages of its responses, which the database deletes with it. A batch save of evidence records rebuilds the page of each record that it saved, and a preview rebuilds none. An identifier has no page of its own: each write to it rebuilds the site pages that cite it, and a delete also rebuilds the evidence pages that cite it. A change to a collection also makes or removes its slide file through `api/services/collection-deck-writer.js`, which the response does not wait for. A failed page step is logged, sets the header `X-Public-Page` to failed and does not undo the write | Every record module | A published record has no page, or a removed one stays online, until `api/scripts/regenerate-pages.js` runs again |
| 2 | The head of each generated page preloads the API read of its row: a `preload` link with `crossorigin` for the address `/api/`, the type and the slug. `renderSeoBlock()` builds the address from `config.type`, and `frontend/assets/js/api.js` fetches the same address for that type (D-073) | Public data access | A different address, or a preload without `crossorigin`, makes the browser fetch the row twice. No page breaks |
| 3 | Each key of `CONTENT_PAGES` has a `[slug].html` template that holds the SEO placeholder comment, and `MODELS` in `api/routes/publish.js` has the same key. There is no script router: each slug gets one real file | Configuration, every record module | A type has no page and no SEO head, or it cannot be published |
| 4 | The address prefixes in `api/scripts/generate-sitemap.js` are the `urlPattern` values of `CONTENT_PAGES` | Configuration | The sitemap sends search engines to addresses that no page serves |
| 5 | The `og:image` and `twitter:image` of a generated page are the record's picture as a full URL, or the site settings `og_image` when the record has no picture. `renderSeoBlock()` makes a `/` path absolute on the site base. Every thumbnail-bearing type names its picture column in `imageColumn`: evidence `image`, essay `essay_thumbnail`, response `response_thumbnail`, historiography `historiography_thumbnail`, blog `blog_thumbnail`, news `news_article_thumbnail` and challenge `challenge_picture`; a type with no picture column keeps `imageColumn` null and the site-default fallback | Site settings, Evidence records, Essay records, Debate and historiography records, News and blog records | A relative address gives social previews no picture, or the site default shows for a record that has one |
| 6 | List and visual pages carry an embedded snapshot, and `frontend/assets/js/utils/data-revalidation.js` draws again only if the live data differs | Public data access, Arbor, Maps, Timeline, Evidence and challenge pages | A renderer that skips the snapshot makes the page flash or jump |
| 7 | A blog post is registered in `MODELS` in `api/routes/publish.js`, in `CONTENT_PAGES`, in `api/scripts/generate-sitemap.js`, in `api/models/search.model.js` and in its `blog_posts_fts` triggers | News and blog records, Search, Database | A post publishes with no page, no sitemap entry or no search result |
| 8 | A generated evidence page with a picture preloads it. `renderImagePreload()` repeats the `srcset` and `sizes` of the primary picture in `frontend/assets/js/evidence-detail.js`, or its `src` when there is no display copy. Both work out the desktop width in `sizes` from the stored size by the same rule. `preloadImageColumn` turns it on, and only the evidence primary picture is preloaded: list thumbnails and dedicated pictures on other types are lazy and never preloaded | Evidence and challenge pages | The picture paints late, or the browser downloads an extra file |
| 9 | After a page changes, the page sync rebuilds `frontend/sitemap.xml` (in production only) and purges the page and the sitemap from the Cloudflare cache. The admin warns on the header of row 1 (`admin/assets/js/admin.js`) | Admin shell, Deploy and server | A search engine reads an address that is gone, the edge serves a removed page for a day, or a failed page step passes unseen |
| 10 | A record's state changes only through `api/routes/publish.js`. Every `PUT` of a publishable type calls `refuseStateChange`, and no admin save sends `published_draft` | Server core, every record module, Admin shell | A save changes what the public sees without the admin asking |
| 11 | Publishing a manual manuscripts list row is refused in `api/routes/publish.js`, beside the evidence-linked refusal, so a manual row can never be republished over the derived Manuscripts list | Resource records | The manual list returns over the derived list |
| 12 | A manuscript publishes only with a technical name (`manuscript_number`); a missing date or location warns in the admin and the linter but does not block publishing. Its state changes only through the publish route for identifiers: the manuscripts update route calls `refuseStateChange` and refuses a `published_draft` in the body | Resource records, Server core | A manuscript with no technical name goes public, or a save publishes without the admin asking |
| 13 | A generated page's meta description, social description and structured-data description come from the plain-text shadow named in the content-page config, truncated and escaped; a body document is never embedded in the generated head. The sitemap stays slug and date only. New editor and renderer assets are ordinary versioned script and stylesheet links: the vendored editor files and licence deploy with the admin, an editor update changes the asset version so caches fetch the new file, and no page references a CDN for the editor | Essay records, Admin editor parts, Deploy and server | A search result or social preview shows JSON, or a stale cached editor mismatches its wrapper after an update |
| 14 | A template that holds the placeholders that `renderPrerender()` fills gets the record's title, breadcrumbs, verses and plain text (without the figure and video blocks that the script moves), for evidence the primary picture as `renderPictures()` draws it, and for a site its picture, modern name and credit as `frontend/assets/js/site-detail.js` sets them, from `generatePage()`, escaped, in the main element only. The one addition outside it is the noscript notice: it names only the parts that the record has and the HTML lacks (evidence: sources, identifiers, figures, videos; site: the facts that only `frontend/assets/js/site-detail.js` draws), links that record's API address, and is absent when nothing is missing. `hidden data-prerender-reveal` becomes `data-prerendered`, `data-prerender-hide` becomes `hidden`, and `hidden data-prerender-picture` is removed only when there is a picture, so the picture's box does not push the text down when the script draws (D-215). The site page's `hidden data-prerender-modern`, `hidden data-prerender-credit` and `hidden data-prerender-site-picture` follow the same rule (D-225). The site picture uses the same AVIF and 720px display files as the evidence picture, and its stored size, so a phone does not fetch the original (D-228). The evidence and site templates hold them; no other template does (D-214) | Evidence and challenge pages, Archaeological sites | A crawler that runs no script finds an empty page, or the page script hides the text it was given |
| 15 | Each `<lastmod>` in `frontend/sitemap.xml` is when that page's content last changed. A record page takes its type's `dateColumn`. A section page takes the later of the last commit of its file in `frontend/` and the newest published record in the tables its `lists` names. A page with no known date has no `<lastmod>`: the generator never writes the day it runs (D-218) | Deploy and server, every record module | Every page reads as changed on every deploy and save, and search engines stop trusting the site's dates |
| 16 | The head of each generated page holds a `BreadcrumbList`: Home, the `breadcrumbTrail` crumbs of its content-page config, then the record at its canonical address. Each crumb's name and address are the ones that the type's template or page script draws in its trail, and a type whose page shows no trail, with a null `breadcrumbTrail`, gets no list | Evidence and challenge pages, Essay and response pages, News and blog pages, Collections, Archaeological sites, Document records | Search engines show a trail that the page does not, or a crumb that leads to a page that does not exist |
| 17 | Each generated record's structured data names the publisher by the `@id` of `PUBLISHER` in `api/services/page-generator.js`, and the full publisher stands in a second block marked `data-seo-keep`, beside the breadcrumb list. `setSEO()` in `frontend/assets/js/seo.js` replaces every other JSON-LD block and leaves that one. The homepage's `WebSite` block in `frontend/index.html` names the same publisher `@id` (D-219). The footer of each public page names that publisher in `sr-only` text, out of sight and out of the tab order, because a reader that drops script blocks misses the structured data (D-271) | Site chrome scripts, Public page shell | After the page script runs, the publisher and breadcrumbs vanish for search engines that run scripts, or the homepage and the records name two publishers |
| 18 | A deploy runs `api/scripts/regenerate-pages.js` while the API serves. Its cleanup reads the published slugs after it lists the page files, and the API saves a record before `api/services/page-sync.js` writes its page. A record unpublished after the run lists the slugs is not an error, and the cleanup removes its page | Deploy and server | A record published during a deploy loses its page |
| 19 | At start-up in production, `api/server.js` calls `writeMissingPages()` in `api/services/page-sync.js`, which writes the page of each published record that has none. On `SIGINT` or `SIGTERM` the API finishes the requests in hand before it exits. Why: a deploy restarts the API, and a kill between a record's write and its page write left the record with a 404 page. `api/tests/page-sync.test.js` | API wiring, Deploy and server | A record published during a deploy has no page until someone publishes it again |
| 20 | A save in `admin/pages/` and each deploy write the `site_pages` text into `frontend/index.html` and `frontend/about.html`, only between their `PAGE` and `HERO-PRELOAD` markers. A save goes live at once. The committed text of both files shows until the first write | Public page shell, Deploy and server | An edit is lost at the next deploy, or a save overwrites the menu and head |
| 21 | A save in `admin/cards/` and each deploy write the `page_cards` rows into `frontend/resources/index.html`, `frontend/debate/index.html` and `frontend/collections/index.html`, only inside the title and description of each card link whose `href` is the row's `card_url`. A row wins over the committed wording. A card that shows a record is saved on the record instead. `api/tests/page-cards.test.js` | Collections, Deploy and server | A reworded card goes back at the next deploy, a changed `href` loses its wording, or a card shows the wrong words |
| 22 | An old address redirects to its record. An `AFTER UPDATE OF slug` trigger on the table of each `CONTENT_PAGES` type writes `slug_redirects`, so every writer is covered. The fallback location of `deploy/nginx.conf` sends an address with no file to `api/routes/redirects.js`, which answers such an address with 301 to the current address of the published record, else 404 | Database, Deploy and server, every record module | A renamed record's old links answer 404 |
| 23 | The evidence PURL, `PURL_PATH` followed by the record number, answers 302 to the present address of the published record, else 404. It reaches `api/routes/redirects.js` through the nginx fallback of row 22, and the address form never changes. The public root holds no file or folder named `id`, because nginx serves it first. The structured data of each evidence page names the PURL as `identifier` | Evidence records, Deploy and server | A printed citation opens nothing |
