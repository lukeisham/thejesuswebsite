# News and blog records

Holds the news links and the author's posts, so that visitors can follow what is new and only published items reach them.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| News and post fields in a `req` body, such as `news_article_title`, `blog_content`, `mla_source_ids` and `link_evidence_ids` | `route` | Signed-in admin |
| The `page` and `limit` query values | `route` | Visitor and AI agents |
| Form fields, the publish buttons and the delete buttons of the news and blog pages | `user action` | Admin |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `api/routes/blog-posts.js`, `api/routes/news-articles.js` | `export` | API wiring |
| `GET /blog-posts`, `GET /news-articles` | `route` | Public data access |
| `GET /blog-posts/:slug`, `GET /news-articles/:slug` | `route` | Public data access, MCP server |
| `GET /blog-posts/admin/:id`, `PUT /blog-posts/:id` | `route` | Admin editor parts |
| `blogPostModel`, `newsArticleModel` | `export` | Publishing |
| `blog_posts`, `news_articles` | `table` | Content index, Publishing, Search |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `db` | `export` | Configuration |
| `pickWritable`, `generateUniqueSlug`, `runUpdate`, `pagedOrBoundedList`, `cachedStatement` | `export` | Database access |
| `getChildren`, `replaceChildren`, `getLinked`, `getLinkedMlaSources`, `getLinkedIdentifiers`, `replaceLinks` | `export` | Database access |
| `requireAuth`, `ERRORS`, `sendError`, `sendValidationError`, `parseIdParam`, `validatePageParams`, `isIdArray` | `export` | Server core |
| `Admin`, `AdminLayout` | `global` | Admin shell |
| `AdminAuth` | `global` | Admin API client |
| `AdminEditorUtils`, `AdminEditorScaffold`, `AdminFormBuilder`, `AdminShortcodeHelp` | `global` | Admin editor parts |
| `AdminImagePicker` | `global` | Uploads and images |
| `AdminMlaSources` | `global` | Sources |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-news-and-blog-records.test.js` covers rows 1 to 6 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | `LIST_COLUMNS` in `api/models/blog-post.model.js` names each post column that `blog-list.js` and `news-and-blog.js` read from a list row | News and blog pages | A list shows no title, date, excerpt or picture |
| 2 | The public post detail supplies `mla_sources` and `identifiers` under these names, which `blog-detail.js` reads | News and blog pages | The bibliography or an identifier marker shows nothing |
| 3 | `POST /news-articles` and `PUT /news-articles/:id` refuse a `news_article_url` whose scheme is not `http:` or `https:`, and a value with no scheme whose first segment has a dot (a bare host such as example.com/x). The scheme list in `api/routes/news-articles.js` equals the one in `frontend/assets/js/utils/safe-url.js` | News and blog pages | A stored javascript link runs when a reader clicks it |
| 4 | A bare `GET /blog-posts` or `GET /news-articles` (no `page` or `limit`) returns the newest 100 rows as a flat array. `getAllPublished` in `api/models/blog-post.model.js` and `api/models/news-article.model.js` both call `pagedOrBoundedList()`, which caps the bare call at the same 100 that its paged read clamps `limit` to, in `api/models/model-helpers.js` | Public data access, visitors and AI agents | A bare request dumps every published post or article, and the two caps drift apart |
| 5 | The paged public lists of posts, essays and historiography return `LIST_COLUMNS` only, never the full body. `frontend/assets/js/blog-list.js`, `frontend/assets/js/essays-list.js` and `frontend/assets/js/historiography-list.js` send `page` and `limit` | Essay records, Debate and historiography records, the list pages | A list downloads every full article |
| 6 | After the add form or the edit form saves an article, `admin/news/index.html` calls `Admin.publishItem` or `Admin.unpublishItem`, because `POST` and `PUT` on `/news-articles` write no page | Publishing | An article published by the checkbox has no page, so its address gives a 404 until the next deploy |
