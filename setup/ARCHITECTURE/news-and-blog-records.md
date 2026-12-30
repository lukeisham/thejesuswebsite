# News and blog records

Holds the news links and the author's posts, so that visitors can follow what is new and only published items reach them.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| News and post fields in a `req` body, such as `news_article_title`, `news_article_archive_url`, `blog_content`, `mla_source_ids` and `link_evidence_ids` | `route` | Signed-in admin |
| The `page` and `limit` query values | `route` | Visitor and AI agents |
| Form fields, the publish buttons and the delete buttons of the news and blog pages | `user action` | Admin |
| Capture lists and saved copy addresses | `service` | Internet Archive (Wayback Machine) |
| A hand run of the news archiving script | `user action` | Operator |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/blog-posts.js`, `api/routes/news-articles.js` | `export` | API wiring |
| `GET /blog-posts`, `GET /news-articles` | `route` | Public data access |
| `GET /blog-posts/:slug`, `GET /news-articles/:slug` | `route` | Public data access, MCP server |
| `GET /blog-posts/admin/:id`, `PUT /blog-posts/:id` | `route` | Admin editor parts |
| `blogPostModel`, `newsArticleModel` | `export` | Publishing |
| `blog_posts`, `news_articles` | `table` | Content index, Pictures, Publishing, Search, Save records, Resource records, Collections, Footnote notes |
| `startNewsArchiving` | `export` | API wiring |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `listAiUses` | `export` | Pictures |
| `isAiParts` | `export` | AI highlight |
| `mountAiUses` | `export` | Admin editor parts |
| `db` | `export` | Configuration |
| `plainText` | `export` | Essay records |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `getChildren`, `replaceChildren`, `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `sendRichTextError`, `parseIdParam`, `validatePageParams`, `isIdArray`, `refuseStateChange`, `isAllowedUrl` | `export` | Server core |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp`, `AdminFootnotesPanel`, `AdminRichTextEditor` | `global` | Admin editor parts |
| `applyRichTextFields`, `validateBodyField`, `isAiUses`, `DEFAULT_AI_USES` | `export` | Essay records |
| `AdminImagePicker`, `AdminInsertImage`, `AdminPictureLibrary` | `global` | Pictures |
| `showToast` | `global` | Admin components |
| `pictures` | `table` | Pictures |
| `AdminMlaSources` | `global` | Sources |
| `loadEnv` | `export` | Configuration |
| `https://web.archive.org/cdx/search/cdx`, `https://web.archive.org/save/` | `service` | Outside (Internet Archive) |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-news-and-blog-records.test.js` covers rows 1 to 6, 8 and 9 by text scan. Row 7 is covered by `api/tests/guide-admin-editor-parts.test.js` and `api/tests/guide-public-text-helpers.test.js`.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `LIST_COLUMNS` in `api/models/blog-post.model.js` names each post column that `blog-list.js` and `news-and-blog.js` read from a list row, including `blog_content_plain` for the excerpt, derived from the body document without footnote text and cut to a bounded length, and never the raw `blog_content` body | News and blog pages | A list shows no title, date, excerpt or picture |
| 2 | The public post detail supplies `mla_sources` and `identifiers` under these names, which `blog-detail.js` reads | News and blog pages | The bibliography or an identifier badge shows nothing |
| 3 | `POST /news-articles` and `PUT /news-articles/:id` refuse a `news_article_url` that `isAllowedUrl` rejects. The shared URL rule and its equality with `safeHref` are Server core row 7 | News and blog pages | A stored javascript link runs when a reader clicks it |
| 4 | A bare `GET /blog-posts` or `GET /news-articles` (no `page` or `limit`) returns the newest 100 rows as a flat array. `getAllPublished` in `api/models/blog-post.model.js` and `api/models/news-article.model.js` both call `pagedOrBoundedList()`, which caps the bare call at the same 100 that its paged read clamps `limit` to, in `api/models/model-helpers.js` | Public data access, visitors and AI agents | A bare request dumps every published post or article, and the two caps drift apart |
| 5 | The paged public lists of posts, essays and historiography return `LIST_COLUMNS` only, never the full body. `frontend/assets/js/blog-list.js`, `frontend/assets/js/essays-list.js` and `frontend/assets/js/historiography-list.js` send `page` and `limit` | Essay records, Debate and historiography records, the list pages | A list downloads every full article |
| 6 | `admin/news/index.html` changes an article's state only through `Admin.publishItem` and `Admin.unpublishItem`. Only a create sends `published_draft` | Publishing | The API refuses the save, or a state change leaves the page behind |
| 7 | Blog `blog_content` is a version 1 JSON document with `blog_content_plain` beside it and no format marker: parenthetical MLA nodes, pull-quote and video blocks, and the plain shadow derived server-side on every save. The list read serves the plain shadow for excerpting and never truncates the raw body. News stays body-less: a news article is a curated external link with no body column and no editor | Essay records, Admin editor parts, Public text helpers, Search | A blog excerpt cuts document JSON in half, a citation renders as a superscript, or news grows a body nothing renders |
| 8 | Blog and news thumbnails are registered pictures chosen through the Pictures picker and insert flow: `blog_thumbnail` with `blog_thumbnail_alt` and `news_article_thumbnail` with `news_article_thumbnail_alt` store the main path and the per-use alt snapshot, and each list read joins `pictures` to name the derivative (`blog_thumbnail_thumb_path`, `news_article_thumbnail_thumb_path`) and the effective alt (`blog_thumbnail_effective_alt`, `news_article_thumbnail_effective_alt`, the per-use alt falling back to the registry alt) in its list columns. The legacy blog `hero_image` stays a read-only fallback on the blog list only | Pictures, News and blog pages | A list downloads the main copy, shows a stale alt, or the hero fallback spreads to pages that never had it |
| 9 | `FRONT_PAGE_NEWS` in `api/models/news-article.model.js` equals the news `limit` that `frontend/assets/js/news-and-blog.js` sends. Only articles past that number are archived | News and blog pages | An article is archived while still on the front page, or is never archived after it leaves |
