# News and blog pages

Shows visitors the latest news and the author's posts, as a combined front page, two lists and single articles.

## 1. Receives

| Input | Kind | From |
| :-- | :-- | :-- |
| The slug in the page address | `snapshot` | Browser address bar |
| News fields such as `news_article_title`, `news_article_url`, `news_article_date` and `metadata_keywords` | `service` | Public data access |
| Post fields such as `blog_title`, `blog_content` and `mla_sources` | `service` | Public data access |
| Lists saved under `news_list_items_v2` and `blog_list_items_v2`, and scroll positions under `news_list_scroll` and `blog_list_scroll`, read only on a Back or Forward visit; a new visit fetches the list again | `snapshot` | Browser session storage |
| Scrolling to `scroll-sentinel` and the `retry-load` button | `user action` | Visitor |

## 2. Exposes

| Name | Kind | Used by |
| :-- | :-- | :-- |
| `frontend/assets/js/news-list.js` | `export` | News and blog records |
| `frontend/assets/js/news-row-link.js` | `export` | News and blog records |
| `frontend/assets/js/news-detail.js` | `export` | News and blog records |
| `frontend/assets/js/news-and-blog.js` | `export` | News and blog records |
| `frontend/assets/js/blog-list.js` | `export` | News and blog records |
| `frontend/assets/js/blog-detail.js` | `export` | News and blog records |

## 3. Uses

| Name | Kind | Owner |
| :-- | :-- | :-- |
| `getNewsArticles`, `getNewsArticleBySlug`, `getBlogPosts`, `getBlogPostBySlug` | `export` | Public data access |
| `getSegment`, `isBackForwardVisit` | `export` | Public routing |
| `html`, `raw`, `renderBadge`, `showToast`, `delegate`, `safeHref`, `requireNode` | `export` | Public DOM helpers |
| `setSEO` | `export` | Site chrome scripts |
| `renderExcerpt`, `formatDate`, `formatDateShort`, `renderRichText`, `formatMlaCitation`, `renderCreatedEditedLine`, `bodyFromRecord`, `hydrateRichTextVideos` | `export` | Public text helpers |
| `numberFigures` | `export` | Public figures |
| `renderFootnoteSection` | `export` | Public text helpers |

## 4. Cross-module behaviour

Guide test: `api/tests/guide-news-and-blog-pages.test.js` covers rows 1 to 7 by text scan.

| # | Must hold | Other side | Breaks silently if violated |
| :-- | :-- | :-- | :-- |
| 1 | Each page that loads a script of this module has every element id that the script looks up | News and blog records | A part of the page stays empty or hidden, with at most a console warning |
| 2 | Each detail link that this module builds starts with the `urlPattern` of a content type | Configuration | A list row or a link leads to the 404 page |
| 3 | Each detail script reads the slug from the path segment that follows its `urlPattern` | Configuration | Every detail page reports that the item is missing |
| 4 | The article page reads only the columns in `WRITABLE_COLUMNS` of the news model | News and blog records | The article page shows `Untitled`, with no source link or keywords |
| 5 | `frontend/assets/js/news-and-blog.js`, `frontend/assets/js/blog-list.js` and `frontend/assets/js/news-list.js` each write the same `news-blog-row` classes, so change the three together | None | One list loses its row layout |
| 6 | Each news and blog list row shows the standard list thumbnail: the registry derivative where one exists, else the stored path, in a `.news-blog-row-thumb` box with `alt=""` and lazy loading, and a `.news-blog-row-thumb--empty` placeholder div where no thumbnail is set, never an image with an empty `src`. The blog list alone falls back to the legacy `hero_image` when no thumbnail is set; that is the only hero exception, and the landing and news lists do not use it | News and blog records, Pictures | A broken-image glyph shows, a screen reader reads each row title twice, or the hero fallback spreads |
| 7 | The fetch preload link in `frontend/news-and-blog/news/index.html` has the href of the first `getNewsArticles` call in `frontend/assets/js/news-list.js`: the same path, `page` value and `limit` value (`PAGE_SIZE`), in the same parameter order. The preload sets no cache header, so the list still revalidates on every load | News list script | The first list request runs twice, or the preload goes unused and the first paint waits for the module chain |
